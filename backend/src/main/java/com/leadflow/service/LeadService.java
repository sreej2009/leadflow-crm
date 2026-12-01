package com.leadflow.service;

import com.leadflow.domain.*;
import com.leadflow.filter.FilterCondition;
import com.leadflow.filter.LeadFilterSpecs;
import com.leadflow.filter.MatchMode;
import com.leadflow.repository.*;
import com.leadflow.security.CurrentUser;
import com.leadflow.web.dto.LeadDtos.CreateLeadRequest;
import com.leadflow.web.dto.LeadDtos.ReassignRequest;
import com.leadflow.web.dto.LeadDtos.StageChangeRequest;
import com.leadflow.web.dto.LeadDtos.UpdateLeadRequest;
import com.leadflow.web.error.ApiException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

/**
 * All lead business rules live here, so they apply no matter which client calls the API.
 */
@Service
@Transactional
public class LeadService {

    private final LeadRepository leads;
    private final UserRepository users;
    private final ActivityRepository activities;
    private final FollowUpRepository followUps;
    private final CurrentUser currentUser;
    private final Clock clock;
    private final ProjectService projectService;
    private final WhatsAppMessageRepository whatsAppMessages;

    public LeadService(LeadRepository leads, UserRepository users, ActivityRepository activities,
                       FollowUpRepository followUps, CurrentUser currentUser, Clock clock,
                       ProjectService projectService, WhatsAppMessageRepository whatsAppMessages) {
        this.leads = leads;
        this.users = users;
        this.activities = activities;
        this.followUps = followUps;
        this.currentUser = currentUser;
        this.clock = clock;
        this.projectService = projectService;
        this.whatsAppMessages = whatsAppMessages;
    }

    // ---------------------------------------------------------------- queries

    @Transactional(readOnly = true)
    public Page<Lead> search(String q, LeadStage stage, Long ownerId, LeadSource source, Pageable pageable) {
        return search(q, stage, ownerId, source, MatchMode.ALL, List.of(), pageable);
    }

    /**
     * Single search path for both the simple list and advanced filters.
     * The caller's ownership scope is ANDed around everything else (including an ANY-match group),
     * so a rep can never filter their way into another rep's leads.
     */
    @Transactional(readOnly = true)
    public Page<Lead> search(String q, LeadStage stage, Long ownerId, LeadSource source,
                             MatchMode match, List<FilterCondition> conditions, Pageable pageable) {
        Specification<Lead> advanced = LeadFilterSpecs.build(
                match == null ? MatchMode.ALL : match, conditions, LocalDate.now(clock), clock.getZone());
        Specification<Lead> spec = Specification.where(LeadSpecs.ownedBy(currentUser.ownerScope()))
                .and(LeadSpecs.ownedBy(ownerId))
                .and(LeadSpecs.hasStage(stage))
                .and(LeadSpecs.hasSource(source))
                .and(LeadSpecs.matches(q))
                .and(advanced);
        return leads.findAll(spec, pageable);
    }

    @Transactional(readOnly = true)
    public List<Lead> pipeline(Long ownerId) {
        Specification<Lead> spec = Specification.where(LeadSpecs.ownedBy(currentUser.ownerScope()))
                .and(LeadSpecs.ownedBy(ownerId));
        return leads.findAll(spec, Sort.by(Sort.Direction.DESC, "updatedAt"));
    }

    /**
     * Loads a lead the caller is allowed to see. A rep asking for someone else's lead gets 404,
     * not 403, so IDs cannot be probed to discover which leads exist.
     */
    @Transactional(readOnly = true)
    public Lead get(Long id) {
        Lead lead = leads.findWithOwnerById(id).orElseThrow(LeadService::notFound);
        Long scope = currentUser.ownerScope();
        if (scope != null && !scope.equals(lead.getOwner().getId())) {
            throw notFound();
        }
        return lead;
    }

    // ---------------------------------------------------------------- commands

    public Lead create(CreateLeadRequest req) {
        User actor = currentUser.entity();
        User owner = resolveOwnerForCreate(actor, req.ownerId());
        String email = normalizeEmail(req.email());
        if (leads.existsByEmailIgnoreCase(email)) {
            throw duplicate(email);
        }

        Lead lead = new Lead();
        lead.setName(req.name().trim());
        lead.setCompany(req.company().trim());
        lead.setEmail(email);
        lead.setPhone(blankToNull(req.phone()));
        lead.setSource(req.source());
        lead.setExpectedValue(req.expectedValue());
        lead.setOwner(owner);
        lead.setStage(LeadStage.NEW); // every lead enters the workflow at the start
        leads.save(lead);

        record(lead, actor, ActivityType.LEAD_CREATED,
                "Created lead from " + lead.getSource().label() + ", owned by " + owner.getName());
        return lead;
    }

    public Lead update(Long id, UpdateLeadRequest req) {
        Lead lead = get(id);
        User actor = currentUser.entity();
        String email = normalizeEmail(req.email());
        if (leads.existsByEmailIgnoreCaseAndIdNot(email, id)) {
            throw duplicate(email);
        }
        if (lead.getStage() == LeadStage.WON && req.expectedValue().signum() <= 0) {
            throw ApiException.businessRule("A won deal must keep an expected deal value greater than 0.");
        }

        // `changes` keeps the existing human-readable summary; `fieldChanges` records exact before/after values.
        List<String> changes = new ArrayList<>();
        List<FieldChange> fieldChanges = new ArrayList<>();
        diff(changes, fieldChanges, "name", "Name", lead.getName(), req.name().trim());
        diff(changes, fieldChanges, "company", "Company", lead.getCompany(), req.company().trim());
        diff(changes, fieldChanges, "email", "Email", lead.getEmail(), email);
        diff(changes, fieldChanges, "phone", "Phone", lead.getPhone(), blankToNull(req.phone()));
        diff(changes, fieldChanges, "source", "Source", lead.getSource().label(), req.source().label());
        if (lead.getExpectedValue().compareTo(req.expectedValue()) != 0) {
            String from = money(lead.getExpectedValue());
            String to = money(req.expectedValue());
            changes.add("expected value " + from + " → " + to);
            fieldChanges.add(new FieldChange("expectedValue", "Deal value", from, to));
        }
        if (changes.isEmpty()) {
            return lead;
        }

        lead.setName(req.name().trim());
        lead.setCompany(req.company().trim());
        lead.setEmail(email);
        lead.setPhone(blankToNull(req.phone()));
        lead.setSource(req.source());
        lead.setExpectedValue(req.expectedValue());

        activities.save(new Activity(lead, actor, ActivityType.LEAD_UPDATED, "Updated " + String.join(", ", changes), fieldChanges));
        return lead;
    }

    public Lead changeStage(Long id, StageChangeRequest req) {
        Lead lead = get(id);
        User actor = currentUser.entity();
        LeadStage from = lead.getStage();
        LeadStage to = req.stage();

        if (from == to) {
            throw ApiException.businessRule("Lead is already in " + to.label() + ".");
        }
        if (from.isTerminal()) {
            throw ApiException.businessRule("This lead is " + from.label() + ". Won and Lost are final stages.");
        }
        if (!from.canTransitionTo(to)) {
            throw ApiException.businessRule("Cannot move a lead from " + from.label() + " to " + to.label()
                    + ". Allowed next stages: " + labels(from) + ".");
        }
        if (to == LeadStage.WON && lead.getExpectedValue().signum() <= 0) {
            throw ApiException.businessRule("Set an expected deal value greater than 0 before marking this lead as Won.");
        }
        String reason = blankToNull(req.lostReason());
        if (to == LeadStage.LOST && reason == null) {
            throw ApiException.businessRule("A reason is required when marking a lead as Lost.");
        }

        lead.setStage(to);
        if (to.isTerminal()) {
            lead.setClosedAt(clock.instant());
        }
        if (to == LeadStage.LOST) {
            lead.setLostReason(reason);
        }

        String message = "Moved from " + from.label() + " to " + to.label();
        if (to == LeadStage.WON) message += " · " + money(lead.getExpectedValue());
        if (to == LeadStage.LOST) message += " · Reason: " + reason;
        record(lead, actor, ActivityType.STAGE_CHANGED, message);
        if (to == LeadStage.WON) {
            // Same transaction: if project creation fails, the stage change rolls back too.
            projectService.createForWonLead(lead, actor);
        }
        return lead;
    }

    /** Admin-only. Open follow-ups assigned to the previous owner move with the lead. */
    public Lead reassign(Long id, ReassignRequest req) {
        if (!currentUser.principal().isAdmin()) {
            throw ApiException.forbidden("Only admins can reassign lead owners.");
        }
        Lead lead = get(id);
        User actor = currentUser.entity();
        User newOwner = users.findById(req.ownerId())
                .orElseThrow(() -> ApiException.badRequest("Selected owner does not exist."));
        User previous = lead.getOwner();
        if (previous.getId().equals(newOwner.getId())) {
            return lead;
        }

        lead.setOwner(newOwner);
        int moved = followUps.reassignOpen(lead.getId(), previous, newOwner);
        projectService.moveToOwner(lead.getId(), newOwner);

        String message = "Reassigned from " + previous.getName() + " to " + newOwner.getName();
        if (moved > 0) message += " · " + moved + " open follow-up" + (moved == 1 ? "" : "s") + " moved";
        record(lead, actor, ActivityType.OWNER_CHANGED, message);
        return lead;
    }

    public void delete(Long id) {
        Lead lead = get(id);
        followUps.deleteByLeadId(lead.getId());
        activities.deleteByLeadId(lead.getId());
        whatsAppMessages.deleteByLeadId(lead.getId());
        projectService.deleteForLead(lead.getId());
        leads.delete(lead);
    }

    /**
     * Creates one CSV row that LeadImportService has already validated (fields, duplicates, owner
     * permission, stage rules). Kept here so imported leads get the same field handling, history and
     * Won → project behaviour as leads created through the UI.
     */
    Lead importRow(CreateLeadRequest req, User owner, LeadStage stage, String lostReason, User actor) {
        Lead lead = new Lead();
        lead.setName(req.name().trim());
        lead.setCompany(req.company().trim());
        lead.setEmail(normalizeEmail(req.email()));
        lead.setPhone(blankToNull(req.phone()));
        lead.setSource(req.source());
        lead.setExpectedValue(req.expectedValue());
        lead.setOwner(owner);
        lead.setStage(stage);
        if (stage.isTerminal()) {
            lead.setClosedAt(clock.instant());
        }
        if (stage == LeadStage.LOST) {
            lead.setLostReason(blankToNull(lostReason));
        }
        leads.save(lead);
        record(lead, actor, ActivityType.LEAD_CREATED, "Imported from CSV · source " + lead.getSource().label()
                + " · stage " + stage.label() + " · owned by " + owner.getName());
        if (stage == LeadStage.WON) {
            projectService.createForWonLead(lead, actor);
        }
        return lead;
    }

    // ---------------------------------------------------------------- helpers

    private User resolveOwnerForCreate(User actor, Long requestedOwnerId) {
        if (requestedOwnerId == null || requestedOwnerId.equals(actor.getId())) {
            return actor;
        }
        if (!actor.isAdmin()) {
            throw ApiException.forbidden("Sales reps can only create leads for themselves.");
        }
        return users.findById(requestedOwnerId)
                .orElseThrow(() -> ApiException.badRequest("Selected owner does not exist."));
    }

    private void record(Lead lead, User actor, ActivityType type, String message) {
        activities.save(new Activity(lead, actor, type, message));
    }

    private static void diff(List<String> changes, List<FieldChange> fieldChanges,
                             String field, String label, String before, String after) {
        if (!Objects.equals(before, after)) {
            changes.add(field);
            fieldChanges.add(new FieldChange(field, label, before, after));
        }
    }

    private static String labels(LeadStage from) {
        return String.join(", ", from.allowedNext().stream().map(LeadStage::label).toList());
    }

    /**
     * Formats rupees with Indian digit grouping (₹24,50,000). Done by hand because
     * java.text.DecimalFormat only supports a single repeating group size.
     */
    static String money(BigDecimal value) {
        BigDecimal abs = value.abs().setScale(2, RoundingMode.HALF_UP);
        boolean wholeRupees = abs.stripTrailingZeros().scale() <= 0;
        String plain = (wholeRupees ? abs.setScale(0, RoundingMode.UNNECESSARY) : abs).toPlainString();
        int dot = plain.indexOf('.');
        String digits = dot < 0 ? plain : plain.substring(0, dot);
        String fraction = dot < 0 ? "" : plain.substring(dot);

        StringBuilder grouped = new StringBuilder();
        int headLength = digits.length() - 3;
        for (int i = 0; i < headLength; i++) {
            if (i > 0 && (headLength - i) % 2 == 0) grouped.append(',');
            grouped.append(digits.charAt(i));
        }
        if (headLength > 0) grouped.append(',');
        grouped.append(digits.substring(Math.max(0, headLength)));

        return (value.signum() < 0 ? "-₹" : "₹") + grouped + fraction;
    }

    static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static ApiException notFound() {
        return ApiException.notFound("Lead not found.");
    }

    private static ApiException duplicate(String email) {
        return ApiException.conflict("A lead with the email " + email + " already exists.");
    }
}
