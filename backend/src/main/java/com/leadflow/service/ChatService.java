package com.leadflow.service;

import com.leadflow.domain.*;
import com.leadflow.repository.ChatMessageRepository;
import com.leadflow.repository.UserRepository;
import com.leadflow.security.CurrentUser;
import com.leadflow.web.dto.ChatDtos.ConversationDto;
import com.leadflow.web.dto.ChatDtos.MessageDto;
import com.leadflow.web.dto.ChatDtos.ShareRequest;
import com.leadflow.web.dto.ChatDtos.ShareTargetDto;
import com.leadflow.web.dto.UserDto;
import com.leadflow.web.error.ApiException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Internal team chat between LeadFlow users.
 *
 * Every operation is relative to the signed-in user: a conversation is "me + one other user", so a
 * caller can only ever read or write their own conversations, and the sender is always taken from the
 * token. Sharing a lead/project first loads it through the caller's permission scope, then checks the
 * recipient could open it too, so sharing can never leak a record.
 */
@Service
@Transactional
public class ChatService {

    static final int THREAD_LIMIT = 200;
    private static final Duration ACTIVE_WINDOW = Duration.ofSeconds(60);

    private final ChatMessageRepository messages;
    private final UserRepository users;
    private final CurrentUser currentUser;
    private final LeadService leadService;
    private final ProjectService projectService;
    private final Clock clock;

    /** Best-effort "active now": when each user last polled chat (single instance, in memory). */
    private final Map<Long, Instant> lastSeen = new ConcurrentHashMap<>();

    public ChatService(ChatMessageRepository messages, UserRepository users, CurrentUser currentUser,
                       LeadService leadService, ProjectService projectService, Clock clock) {
        this.messages = messages;
        this.users = users;
        this.currentUser = currentUser;
        this.leadService = leadService;
        this.projectService = projectService;
        this.clock = clock;
    }

    /** Every teammate, most recent conversation first, with last message and unread count. */
    @Transactional(readOnly = true)
    public List<ConversationDto> conversations() {
        Long me = touch();
        return users.findAll(Sort.by("name")).stream()
                .filter(u -> !u.getId().equals(me))
                .map(u -> {
                    MessageDto last = messages.findThread(me, u.getId(), PageRequest.of(0, 1)).stream()
                            .findFirst().map(m -> MessageDto.from(m, me)).orElse(null);
                    return new ConversationDto(UserDto.from(u), last,
                            messages.countBySenderIdAndRecipientIdAndReadAtIsNull(u.getId(), me), isActive(u.getId()));
                })
                .sorted(Comparator.comparing((ConversationDto c) -> c.lastMessage() == null ? Instant.EPOCH : c.lastMessage().createdAt())
                        .reversed())
                .toList();
    }

    /** The latest messages between me and {@code otherId}, oldest first. */
    @Transactional(readOnly = true)
    public List<MessageDto> thread(Long otherId) {
        Long me = touch();
        User other = teammate(otherId);
        List<MessageDto> list = messages.findThread(me, other.getId(), PageRequest.of(0, THREAD_LIMIT)).stream()
                .map(m -> MessageDto.from(m, me)).toList();
        return list.reversed();
    }

    public MessageDto send(Long otherId, String body) {
        User sender = currentUser.entity();
        User recipient = teammate(otherId);
        return MessageDto.from(messages.save(new ChatMessage(sender, recipient, ChatMessage.Kind.TEXT, body.trim(), null)),
                sender.getId());
    }

    public void markRead(Long otherId) {
        User other = teammate(otherId);
        messages.markRead(currentUser.principal().id(), other.getId(), clock.instant());
    }

    @Transactional(readOnly = true)
    public long unreadCount() {
        return messages.countByRecipientIdAndReadAtIsNull(touch());
    }

    /** Teammates and whether each may view the given lead or project (for the share picker). */
    @Transactional(readOnly = true)
    public List<ShareTargetDto> shareTargets(Long leadId, Long projectId) {
        Lead lead = sharedLead(leadId, projectId);
        Long me = currentUser.principal().id();
        return users.findAll(Sort.by("name")).stream()
                .filter(u -> !u.getId().equals(me))
                .map(u -> new ShareTargetDto(UserDto.from(u), canView(u, lead)))
                .toList();
    }

    public MessageDto share(ShareRequest req) {
        if ((req.leadId() == null) == (req.projectId() == null)) {
            throw ApiException.badRequest("Share either a lead or a project.");
        }
        User sender = currentUser.entity();
        User recipient = teammate(req.recipientId());
        ChatCard card;
        ChatMessage.Kind kind;
        if (req.leadId() != null) {
            Lead lead = leadService.get(req.leadId()); // 404 if the sender can't see it
            requireCanView(recipient, lead, "lead");
            kind = ChatMessage.Kind.LEAD;
            card = new ChatCard("LEAD", lead.getId(), lead.getId(), lead.getName(), lead.getCompany(),
                    lead.getStage().label(), lead.getExpectedValue(), lead.getOwner().getName(), null, null);
        } else {
            Project project = projectService.load(req.projectId()); // 404 if the sender can't see it
            requireCanView(recipient, project.getLead(), "project");
            int done = (int) project.getTasks().stream().filter(ProjectTask::isDone).count();
            kind = ChatMessage.Kind.PROJECT;
            card = new ChatCard("PROJECT", project.getId(), project.getLead().getId(), project.getName(),
                    project.getCompany(), project.getStatus() == Project.Status.COMPLETED ? "Completed" : "Active",
                    project.getLead().getExpectedValue(), project.getOwner().getName(), done, project.getTasks().size());
        }
        String note = req.note() == null || req.note().isBlank() ? null : req.note().trim();
        return MessageDto.from(messages.save(new ChatMessage(sender, recipient, kind, note, card)), sender.getId());
    }

    /** Same rule as everywhere else: admins see every lead, a rep only the leads they own. */
    static boolean canView(User user, Lead lead) {
        return user.isAdmin() || lead.getOwner().getId().equals(user.getId());
    }

    private void requireCanView(User recipient, Lead lead, String what) {
        if (!canView(recipient, lead)) {
            throw ApiException.businessRule(recipient.getName() + " can't view this " + what
                    + ". Only its owner and admins can open it, so it wasn't shared.");
        }
    }

    private Lead sharedLead(Long leadId, Long projectId) {
        if ((leadId == null) == (projectId == null)) {
            throw ApiException.badRequest("Pass either leadId or projectId.");
        }
        return leadId != null ? leadService.get(leadId) : projectService.load(projectId).getLead();
    }

    /** Another existing user; you can't open a conversation with yourself. */
    private User teammate(Long id) {
        if (id == null) throw ApiException.badRequest("Choose a teammate.");
        if (id.equals(currentUser.principal().id())) {
            throw ApiException.businessRule("You can't message yourself.");
        }
        return users.findById(id).orElseThrow(() -> ApiException.notFound("User not found."));
    }

    private Long touch() {
        Long me = currentUser.principal().id();
        lastSeen.put(me, clock.instant());
        return me;
    }

    private boolean isActive(Long userId) {
        Instant seen = lastSeen.get(userId);
        return seen != null && seen.isAfter(clock.instant().minus(ACTIVE_WINDOW));
    }
}
