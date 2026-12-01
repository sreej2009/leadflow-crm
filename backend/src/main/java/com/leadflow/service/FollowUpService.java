package com.leadflow.service;

import com.leadflow.domain.*;
import com.leadflow.repository.ActivityRepository;
import com.leadflow.repository.FollowUpRepository;
import com.leadflow.repository.FollowUpSpecs;
import com.leadflow.repository.UserRepository;
import com.leadflow.security.CurrentUser;
import com.leadflow.web.dto.FollowUpDtos.CreateFollowUpRequest;
import com.leadflow.web.dto.FollowUpDtos.FollowUpDto;
import com.leadflow.web.dto.FollowUpDtos.FollowUpStatus;
import com.leadflow.web.dto.FollowUpDtos.UpdateFollowUpRequest;
import com.leadflow.web.error.ApiException;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Service
@Transactional
public class FollowUpService {

    private static final DateTimeFormatter DUE_FORMAT = DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.US);

    private final FollowUpRepository followUps;
    private final UserRepository users;
    private final ActivityRepository activities;
    private final LeadService leadService;
    private final CurrentUser currentUser;
    private final Clock clock;

    public FollowUpService(FollowUpRepository followUps, UserRepository users, ActivityRepository activities,
                           LeadService leadService, CurrentUser currentUser, Clock clock) {
        this.followUps = followUps;
        this.users = users;
        this.activities = activities;
        this.leadService = leadService;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    public LocalDate today() {
        return LocalDate.now(clock);
    }

    @Transactional(readOnly = true)
    public List<FollowUpDto> forLead(Long leadId) {
        leadService.get(leadId); // access check
        LocalDate today = today();
        return followUps.findByLeadIdOrderByCompletedAscDueDateAsc(leadId).stream()
                .map(f -> FollowUpDto.from(f, today)).toList();
    }

    /** Follow-ups across all leads visible to the caller, filtered by derived status (null = all open). */
    @Transactional(readOnly = true)
    public List<FollowUpDto> list(FollowUpStatus status) {
        LocalDate today = today();
        Specification<FollowUp> spec = Specification.where(FollowUpSpecs.onLeadsOwnedBy(currentUser.ownerScope()));
        Sort sort = Sort.by("dueDate").ascending().and(Sort.by("id"));
        if (status == null) {
            spec = spec.and(FollowUpSpecs.completed(false));
        } else {
            spec = switch (status) {
                case OVERDUE -> spec.and(FollowUpSpecs.completed(false)).and(FollowUpSpecs.dueBefore(today));
                case DUE_TODAY -> spec.and(FollowUpSpecs.completed(false)).and(FollowUpSpecs.dueOn(today));
                case UPCOMING -> spec.and(FollowUpSpecs.completed(false)).and(FollowUpSpecs.dueAfter(today));
                case COMPLETED -> spec.and(FollowUpSpecs.completed(true));
            };
            if (status == FollowUpStatus.COMPLETED) {
                sort = Sort.by("completedAt").descending();
            }
        }
        return followUps.findAll(spec, sort).stream().map(f -> FollowUpDto.from(f, today)).toList();
    }

    @Transactional(readOnly = true)
    public long countOpen(FollowUpStatus status) {
        LocalDate today = today();
        Specification<FollowUp> spec = Specification.where(FollowUpSpecs.onLeadsOwnedBy(currentUser.ownerScope()))
                .and(FollowUpSpecs.completed(false))
                .and(status == FollowUpStatus.OVERDUE ? FollowUpSpecs.dueBefore(today) : FollowUpSpecs.dueOn(today));
        return followUps.count(spec);
    }

    public FollowUpDto create(Long leadId, CreateFollowUpRequest req) {
        Lead lead = leadService.get(leadId);
        User actor = currentUser.entity();
        if (req.dueDate().isBefore(today())) {
            throw ApiException.businessRule("Due date cannot be in the past.");
        }
        User assignee = resolveAssignee(lead, req.assigneeId());

        FollowUp followUp = followUps.save(new FollowUp(lead, req.title().trim(), req.dueDate(), assignee));
        record(lead, actor, ActivityType.FOLLOW_UP_CREATED, "Scheduled follow-up \"" + followUp.getTitle()
                + "\" for " + DUE_FORMAT.format(followUp.getDueDate()) + " · " + assignee.getName());
        return FollowUpDto.from(followUp, today());
    }

    public FollowUpDto setCompleted(Long id, boolean completed) {
        FollowUp followUp = loadAccessible(id);
        if (followUp.isCompleted() == completed) {
            return FollowUpDto.from(followUp, today());
        }
        followUp.setCompleted(completed);
        record(followUp.getLead(), currentUser.entity(),
                completed ? ActivityType.FOLLOW_UP_COMPLETED : ActivityType.FOLLOW_UP_REOPENED,
                (completed ? "Completed follow-up \"" : "Reopened follow-up \"") + followUp.getTitle() + "\"");
        return FollowUpDto.from(followUp, today());
    }

    /**
     * Partial update. Details (title / due date / assignee) are validated with the same rules as
     * creation and recorded as one FOLLOW_UP_UPDATED history event with before/after values;
     * completion keeps its existing behaviour and events.
     */
    public FollowUpDto update(Long id, UpdateFollowUpRequest req) {
        if (req.isEmpty()) {
            throw ApiException.badRequest("Nothing to update.");
        }
        FollowUp followUp = loadAccessible(id);
        User actor = currentUser.entity();
        String originalTitle = followUp.getTitle();
        List<FieldChange> changes = new ArrayList<>();

        if (req.title() != null) {
            String title = req.title().trim();
            if (title.isEmpty()) {
                throw ApiException.badRequest("Title is required.");
            }
            if (!title.equals(followUp.getTitle())) {
                changes.add(new FieldChange("title", "Title", followUp.getTitle(), title));
                followUp.setTitle(title);
            }
        }
        if (req.dueDate() != null && !req.dueDate().equals(followUp.getDueDate())) {
            if (req.dueDate().isBefore(today())) {
                throw ApiException.businessRule("Due date cannot be in the past.");
            }
            changes.add(new FieldChange("dueDate", "Due date",
                    DUE_FORMAT.format(followUp.getDueDate()), DUE_FORMAT.format(req.dueDate())));
            followUp.setDueDate(req.dueDate());
        }
        if (req.assigneeId() != null && !req.assigneeId().equals(followUp.getAssignee().getId())) {
            User assignee = resolveAssignee(followUp.getLead(), req.assigneeId());
            changes.add(new FieldChange("assignee", "Assignee", followUp.getAssignee().getName(), assignee.getName()));
            followUp.setAssignee(assignee);
        }
        if (!changes.isEmpty()) {
            activities.save(new Activity(followUp.getLead(), actor, ActivityType.FOLLOW_UP_UPDATED,
                    "Updated follow-up \"" + originalTitle + "\"", changes));
        }
        if (req.completed() != null) {
            return setCompleted(id, req.completed());
        }
        return FollowUpDto.from(followUp, today());
    }

    public void delete(Long id) {
        FollowUp followUp = loadAccessible(id);
        record(followUp.getLead(), currentUser.entity(), ActivityType.FOLLOW_UP_DELETED,
                "Removed follow-up \"" + followUp.getTitle() + "\"");
        followUps.delete(followUp);
    }

    /**
     * Assignee must be someone who can see the lead: its owner or an admin.
     * Defaults to the lead owner.
     */
    private User resolveAssignee(Lead lead, Long assigneeId) {
        if (assigneeId == null || assigneeId.equals(lead.getOwner().getId())) {
            return lead.getOwner();
        }
        User assignee = users.findById(assigneeId)
                .orElseThrow(() -> ApiException.badRequest("Selected assignee does not exist."));
        if (!assignee.isAdmin()) {
            throw ApiException.businessRule("Follow-ups can only be assigned to the lead owner or an admin.");
        }
        return assignee;
    }

    private FollowUp loadAccessible(Long id) {
        FollowUp followUp = followUps.findWithLeadById(id)
                .orElseThrow(() -> ApiException.notFound("Follow-up not found."));
        Long scope = currentUser.ownerScope();
        if (scope != null && !scope.equals(followUp.getLead().getOwner().getId())) {
            throw ApiException.notFound("Follow-up not found.");
        }
        return followUp;
    }

    private void record(Lead lead, User actor, ActivityType type, String message) {
        activities.save(new Activity(lead, actor, type, message));
    }
}
