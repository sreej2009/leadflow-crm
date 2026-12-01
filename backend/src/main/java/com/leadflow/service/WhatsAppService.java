package com.leadflow.service;

import com.leadflow.domain.*;
import com.leadflow.domain.WhatsAppMessage.Direction;
import com.leadflow.domain.WhatsAppMessage.Status;
import com.leadflow.repository.ActivityRepository;
import com.leadflow.repository.LeadRepository;
import com.leadflow.repository.WhatsAppMessageRepository;
import com.leadflow.security.CurrentUser;
import com.leadflow.web.dto.WhatsAppDtos.ConversationDto;
import com.leadflow.web.dto.WhatsAppDtos.MessageDto;
import com.leadflow.web.error.ApiException;
import com.leadflow.whatsapp.WhatsAppPhone;
import com.leadflow.whatsapp.WhatsAppProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.Optional;

/**
 * WhatsApp conversations with external leads.
 *
 * Every user-facing call loads the lead through {@link LeadService#get}, so a rep can only read or
 * message leads they own (others get 404), exactly like the rest of the API. The recipient number always
 * comes from the lead record, never from the client. Sent/received messages are also written to the
 * lead's history so they appear in the timeline.
 */
@Service
@Transactional
public class WhatsAppService {

    private static final Logger log = LoggerFactory.getLogger(WhatsAppService.class);
    static final String PHONE_REQUIRED =
            "Phone number required: add a WhatsApp number with country code (e.g. +91 98765 43210) to this lead first.";

    private final LeadService leadService;
    private final LeadRepository leads;
    private final WhatsAppMessageRepository messages;
    private final ActivityRepository activities;
    private final CurrentUser currentUser;
    private final WhatsAppProvider provider;

    public WhatsAppService(LeadService leadService, LeadRepository leads, WhatsAppMessageRepository messages,
                           ActivityRepository activities, CurrentUser currentUser, WhatsAppProvider provider) {
        this.leadService = leadService;
        this.leads = leads;
        this.messages = messages;
        this.activities = activities;
        this.currentUser = currentUser;
        this.provider = provider;
    }

    public boolean live() {
        return provider.live();
    }

    @Transactional(readOnly = true)
    public ConversationDto conversation(Long leadId) {
        Lead lead = leadService.get(leadId); // authorization: 404 if not visible to the caller
        return new ConversationDto(lead.getId(), lead.getName(), lead.getCompany(), lead.getOwner().getName(),
                lead.getExpectedValue(), lead.getPhone(),
                WhatsAppPhone.isValid(lead.getPhone()), provider.live() ? "LIVE" : "DEMO", provider.id(),
                WhatsAppPhone.clickToChatUrl(lead.getPhone()),
                messages.findByLeadIdOrderByCreatedAtAscIdAsc(lead.getId()).stream().map(MessageDto::from).toList());
    }

    public MessageDto send(Long leadId, String body) {
        Lead lead = leadService.get(leadId);
        String to = WhatsAppPhone.normalize(lead.getPhone());
        if (to == null) throw ApiException.businessRule(PHONE_REQUIRED);
        User sender = currentUser.entity();
        String text = body.trim();

        WhatsAppProvider.SendResult result = provider.send(to, text);
        WhatsAppMessage saved = messages.save(new WhatsAppMessage(lead, Direction.OUTBOUND, text, to, result.status(),
                provider.id(), result.providerMessageId(), result.error(), sender));

        if (result.status() != Status.FAILED) {
            String label = provider.live() ? "WhatsApp sent" : "WhatsApp sent [demo — not delivered]";
            activities.save(new Activity(lead, sender, ActivityType.WHATSAPP_SENT, label + ": \"" + preview(text) + "\""));
        }
        return MessageDto.from(saved);
    }

    /**
     * Demo mode only: records a pretend reply from the lead so the inbound side of the workflow can be
     * shown. Clearly labelled as simulated; unavailable when a real provider is configured.
     */
    public MessageDto simulateReply(Long leadId, String body) {
        if (provider.live()) throw ApiException.notFound("Simulated replies are only available in demo mode.");
        Lead lead = leadService.get(leadId);
        String from = WhatsAppPhone.normalize(lead.getPhone());
        if (from == null) throw ApiException.businessRule(PHONE_REQUIRED);
        String text = body.trim();
        WhatsAppMessage saved = messages.save(new WhatsAppMessage(lead, Direction.INBOUND, text, from, Status.RECEIVED,
                provider.id(), null, null, null));
        activities.save(new Activity(lead, null, ActivityType.WHATSAPP_RECEIVED,
                "WhatsApp received [demo — simulated reply]: \"" + preview(text) + "\""));
        return MessageDto.from(saved);
    }

    /**
     * Inbound message from the WhatsApp webhook (already signature-verified by the controller).
     * Attached to the lead with that phone number; ignored if no lead matches or it was already stored.
     */
    public Optional<Long> handleIncomingMessage(String fromDigits, String body, String providerMessageId) {
        if (providerMessageId != null && messages.existsByProviderMessageId(providerMessageId)) return Optional.empty();
        String from = WhatsAppPhone.normalize(fromDigits);
        if (from == null || body == null || body.isBlank()) return Optional.empty();
        Optional<Lead> match = leads.findByPhoneIsNotNull().stream()
                .filter(l -> from.equals(WhatsAppPhone.normalize(l.getPhone())))
                .max(Comparator.comparing(Lead::getId));
        if (match.isEmpty()) {
            log.info("WhatsApp: inbound message from an unknown number ignored");
            return Optional.empty();
        }
        Lead lead = match.get();
        String text = body.trim();
        messages.save(new WhatsAppMessage(lead, Direction.INBOUND, text, from, Status.RECEIVED, provider.id(),
                providerMessageId, null, null));
        activities.save(new Activity(lead, null, ActivityType.WHATSAPP_RECEIVED, "WhatsApp received: \"" + preview(text) + "\""));
        return Optional.of(lead.getId());
    }

    /** Delivery receipts from the webhook (sent → delivered → read, or failed). */
    public void handleStatusUpdate(String providerMessageId, String status) {
        Status next = switch (status == null ? "" : status) {
            case "sent" -> Status.SENT;
            case "delivered" -> Status.DELIVERED;
            case "read" -> Status.READ;
            case "failed" -> Status.FAILED;
            default -> null;
        };
        if (next == null || providerMessageId == null) return;
        messages.findFirstByProviderMessageId(providerMessageId).ifPresent(m -> m.setStatus(next));
    }

    static String preview(String text) {
        String oneLine = text.replaceAll("\\s+", " ").trim();
        return oneLine.length() <= 300 ? oneLine : oneLine.substring(0, 299) + "…";
    }
}
