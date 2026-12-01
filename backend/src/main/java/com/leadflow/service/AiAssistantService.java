package com.leadflow.service;

import com.leadflow.ai.AiPromptBuilder;
import com.leadflow.ai.AiProvider;
import com.leadflow.ai.AiRequest;
import com.leadflow.ai.AiRequest.AiTask;
import com.leadflow.ai.LeadContext;
import com.leadflow.domain.Activity;
import com.leadflow.domain.ActivityType;
import com.leadflow.domain.FollowUp;
import com.leadflow.domain.Lead;
import com.leadflow.repository.ActivityRepository;
import com.leadflow.repository.FollowUpRepository;
import com.leadflow.web.dto.AiDtos.AiResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;

/**
 * AI assistant for one lead. The lead is loaded through LeadService.get, so a rep asking about another
 * rep's lead gets the same 404 as everywhere else; only that lead's own data goes into the prompt.
 */
@Service
@Transactional(readOnly = true)
public class AiAssistantService {

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("MMM d", Locale.US);

    private final LeadService leadService;
    private final FollowUpRepository followUps;
    private final ActivityRepository activities;
    private final AiProvider provider;
    private final Clock clock;

    public AiAssistantService(LeadService leadService, FollowUpRepository followUps, ActivityRepository activities,
                              AiProvider provider, Clock clock) {
        this.leadService = leadService;
        this.followUps = followUps;
        this.activities = activities;
        this.provider = provider;
        this.clock = clock;
    }

    public AiResponse generate(Long leadId, AiTask task) {
        return generate(leadId, task, null);
    }

    /** @param draft the user's current WhatsApp text, used by the rewrite tasks (may be null) */
    public AiResponse generate(Long leadId, AiTask task, String draft) {
        Lead lead = leadService.get(leadId); // authorization: 404 if not visible to the caller
        LeadContext context = context(lead);
        AiProvider.AiOutput out = provider.generate(new AiRequest(task, context, AiPromptBuilder.build(task, context, draft), draft));
        return new AiResponse(task.name(), provider.live() ? "LIVE" : "DEMO", provider.id(),
                out.title(), out.subject(), out.content(), clock.instant());
    }

    LeadContext context(Lead lead) {
        LocalDate today = LocalDate.now(clock);
        ZoneId zone = clock.getZone();
        List<FollowUp> fus = followUps.findByLeadIdOrderByCompletedAscDueDateAsc(lead.getId());
        List<Activity> history = activities.findByLeadIdOrderByCreatedAtDescIdDesc(lead.getId());

        Integer daysInStage = history.stream()
                .filter(a -> a.getType() == ActivityType.STAGE_CHANGED || a.getType() == ActivityType.LEAD_CREATED)
                .findFirst()
                .map(a -> (int) ChronoUnit.DAYS.between(a.getCreatedAt().atZone(zone).toLocalDate(), today))
                .orElse(null);

        return new LeadContext(
                lead.getName(), lead.getCompany(), lead.getEmail(), lead.getPhone(), lead.getSource().label(),
                lead.getExpectedValue(), LeadService.money(lead.getExpectedValue()), lead.getStage(),
                lead.getOwner().getName(), lead.getLostReason(), daysInStage,
                fus.stream().filter(f -> !f.isCompleted())
                        .map(f -> new LeadContext.OpenFollowUp(f.getTitle(), f.getDueDate(),
                                Math.max(0, ChronoUnit.DAYS.between(f.getDueDate(), today))))
                        .toList(),
                fus.stream().filter(FollowUp::isCompleted)
                        .sorted((a, b) -> compareDesc(a.getCompletedAt(), b.getCompletedAt()))
                        .map(f -> f.getTitle() + (f.getCompletedAt() != null ? " (" + DATE.format(f.getCompletedAt().atZone(zone)) + ")" : ""))
                        .limit(5).toList(),
                history.stream().limit(10)
                        .map(a -> DATE.format(a.getCreatedAt().atZone(zone)) + " — " + a.getMessage())
                        .toList(),
                today);
    }

    private static int compareDesc(Instant a, Instant b) {
        if (a == null) return 1;
        if (b == null) return -1;
        return b.compareTo(a);
    }
}
