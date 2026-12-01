package com.leadflow.config;

import com.leadflow.domain.*;
import com.leadflow.repository.ActivityRepository;
import com.leadflow.repository.FollowUpRepository;
import com.leadflow.repository.LeadRepository;
import com.leadflow.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * Seeds one admin, two sales reps and a believable pipeline on first start (empty database only).
 *
 * Demo credentials:
 *   admin@leadflow.io  / admin123
 *   sarah@leadflow.io  / sales123
 *   marcus@leadflow.io / sales123
 */
@Component
@org.springframework.core.annotation.Order(1)
public class DataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final UserRepository users;
    private final LeadRepository leads;
    private final FollowUpRepository followUps;
    private final ActivityRepository activities;
    private final PasswordEncoder encoder;
    private final Clock clock;

    public DataSeeder(UserRepository users, LeadRepository leads, FollowUpRepository followUps,
                      ActivityRepository activities, PasswordEncoder encoder, Clock clock) {
        this.users = users;
        this.leads = leads;
        this.followUps = followUps;
        this.activities = activities;
        this.encoder = encoder;
        this.clock = clock;
    }

    private record SeedLead(String name, String company, String email, String phone, LeadSource source,
                            int value, LeadStage stage, int ownerIdx, int ageDays, String lostReason) {
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (users.count() > 0) {
            return;
        }
        User admin = users.save(new User("Ava Mitchell", "admin@leadflow.io", encoder.encode("admin123"), Role.ADMIN));
        User sarah = users.save(new User("Sarah Chen", "sarah@leadflow.io", encoder.encode("sales123"), Role.SALES_REP));
        User marcus = users.save(new User("Marcus Reed", "marcus@leadflow.io", encoder.encode("sales123"), Role.SALES_REP));
        List<User> reps = List.of(sarah, marcus);

        List<SeedLead> seed = List.of(
                new SeedLead("Priya Raman", "Northwind Logistics", "priya.raman@northwind.example", "+1 415 555 0142", LeadSource.WEBSITE, 18000, LeadStage.NEW, 0, 2, null),
                new SeedLead("Daniel Okafor", "Brightline Health", "d.okafor@brightline.example", "+1 312 555 0198", LeadSource.REFERRAL, 42000, LeadStage.CONTACTED, 0, 9, null),
                new SeedLead("Elena Petrova", "Cobalt Analytics", "elena@cobalt.example", "+1 646 555 0117", LeadSource.WEBSITE, 26500, LeadStage.QUALIFIED, 0, 16, null),
                new SeedLead("James Whitaker", "Harbor & Finch", "jwhitaker@harborfinch.example", "+1 617 555 0133", LeadSource.COLD_CALL, 64000, LeadStage.PROPOSAL_SENT, 0, 24, null),
                new SeedLead("Sofia Alvarez", "Lumen Retail Group", "sofia.alvarez@lumenretail.example", "+1 213 555 0161", LeadSource.REFERRAL, 38000, LeadStage.WON, 0, 30, null),
                new SeedLead("Tom Becker", "Ridgeway Manufacturing", "tbecker@ridgeway.example", "+1 503 555 0175", LeadSource.COLD_CALL, 15000, LeadStage.LOST, 0, 35, "Chose a competitor with an existing ERP integration."),
                new SeedLead("Hannah Lee", "Pinecrest Schools", "hannah.lee@pinecrest.example", "+1 206 555 0109", LeadSource.WEBSITE, 9500, LeadStage.NEW, 0, 1, null),
                new SeedLead("Omar Haddad", "Atlas Freight", "omar@atlasfreight.example", "+1 469 555 0127", LeadSource.OTHER, 51000, LeadStage.QUALIFIED, 0, 12, null),
                new SeedLead("Grace Kim", "Verdant Energy", "grace.kim@verdant.example", "+1 720 555 0152", LeadSource.REFERRAL, 72000, LeadStage.PROPOSAL_SENT, 0, 20, null),
                new SeedLead("Lucas Moreau", "Silverline Studios", "lucas@silverline.example", null, LeadSource.WEBSITE, 0, LeadStage.NEW, 0, 4, null),
                new SeedLead("Noah Patel", "Quantum Ledger", "noah.patel@quantumledger.example", "+1 917 555 0188", LeadSource.COLD_CALL, 33000, LeadStage.CONTACTED, 1, 6, null),
                new SeedLead("Mia Johansson", "Fjord Outdoor Co.", "mia@fjordoutdoor.example", "+1 612 555 0139", LeadSource.WEBSITE, 12500, LeadStage.NEW, 1, 3, null),
                new SeedLead("Ethan Brooks", "Keystone Legal", "ebrooks@keystonelegal.example", "+1 215 555 0124", LeadSource.REFERRAL, 47000, LeadStage.QUALIFIED, 1, 14, null),
                new SeedLead("Isabella Rossi", "Aurora Hospitality", "isabella.rossi@aurora.example", "+1 305 555 0146", LeadSource.REFERRAL, 88000, LeadStage.PROPOSAL_SENT, 1, 27, null),
                new SeedLead("William Grant", "Granite Construction", "wgrant@granite.example", "+1 702 555 0193", LeadSource.COLD_CALL, 54000, LeadStage.WON, 1, 40, null),
                new SeedLead("Chloe Martin", "Bluebird Media", "chloe@bluebirdmedia.example", "+1 323 555 0158", LeadSource.WEBSITE, 21000, LeadStage.WON, 1, 22, null),
                new SeedLead("Ryan O'Connor", "Summit Fitness", "ryan.oconnor@summitfit.example", "+1 480 555 0111", LeadSource.OTHER, 8000, LeadStage.LOST, 1, 28, "Budget frozen until next fiscal year."),
                new SeedLead("Zara Ahmed", "Nimbus Cloud", "zara.ahmed@nimbus.example", "+1 408 555 0172", LeadSource.WEBSITE, 29000, LeadStage.CONTACTED, 1, 8, null),
                new SeedLead("Leo Fischer", "Meridian Insurance", "leo.fischer@meridian.example", "+1 858 555 0185", LeadSource.COLD_CALL, 61000, LeadStage.QUALIFIED, 1, 18, null),
                new SeedLead("Amelia Scott", "Copperleaf Foods", "amelia@copperleaf.example", "+1 615 555 0120", LeadSource.REFERRAL, 17500, LeadStage.NEW, 1, 0, null),
                new SeedLead("Benjamin Wu", "Orbit Robotics", "ben.wu@orbitrobotics.example", "+1 650 555 0166", LeadSource.WEBSITE, 96000, LeadStage.CONTACTED, 0, 5, null),
                new SeedLead("Olivia Turner", "Evergreen Dental", "olivia.turner@evergreen.example", "+1 971 555 0107", LeadSource.OTHER, 11000, LeadStage.CONTACTED, 1, 11, null)
        );

        Instant now = clock.instant();
        LocalDate today = LocalDate.now(clock);
        for (SeedLead s : seed) {
            User owner = reps.get(s.ownerIdx());
            Instant created = now.minus(Duration.ofDays(s.ageDays())).minus(Duration.ofHours(3));

            Lead lead = new Lead();
            lead.setName(s.name());
            lead.setCompany(s.company());
            lead.setEmail(s.email());
            lead.setPhone(s.phone());
            lead.setSource(s.source());
            lead.setExpectedValue(BigDecimal.valueOf(s.value()));
            lead.setOwner(owner);
            lead.setStage(s.stage());
            lead.setLostReason(s.lostReason());
            lead.setCreatedAt(created);
            if (s.stage().isTerminal()) {
                // Most deals closed within the current month (hours ago), older ones well before it.
                lead.setClosedAt(s.ageDays() > 35
                        ? now.minus(Duration.ofDays(20))
                        : now.minus(Duration.ofHours(2 + s.ageDays() % 5)));
            }
            leads.save(lead);
            seedHistory(lead, owner, admin, created, now);
        }

        // Follow-ups: a mix of overdue, due today, upcoming and done, so every state is visible.
        List<Lead> all = leads.findAll();
        followUp(all, "Priya Raman", "Intro call to qualify needs", today, admin, false);
        followUp(all, "Daniel Okafor", "Send case study on clinic rollout", today.minusDays(2), null, false);
        followUp(all, "Elena Petrova", "Book technical deep-dive with data team", today.plusDays(2), null, false);
        followUp(all, "James Whitaker", "Chase proposal feedback", today.minusDays(1), null, false);
        followUp(all, "Grace Kim", "Negotiate multi-year discount", today, null, false);
        followUp(all, "Omar Haddad", "Share pricing for 50 seats", today.plusDays(5), null, false);
        followUp(all, "Sofia Alvarez", "Kickoff handover to onboarding", today.minusDays(3), null, true);
        followUp(all, "Noah Patel", "Follow up on discovery questions", today.minusDays(4), null, false);
        followUp(all, "Isabella Rossi", "Review redlines with legal", today, null, false);
        followUp(all, "Ethan Brooks", "Demo for managing partners", today.plusDays(3), null, false);
        followUp(all, "Zara Ahmed", "Send security questionnaire", today.plusDays(1), null, false);
        followUp(all, "Leo Fischer", "Confirm budget owner", today.minusDays(1), null, false);
        followUp(all, "Benjamin Wu", "Schedule on-site visit", today.plusDays(7), null, false);
        followUp(all, "Mia Johansson", "First outreach email", today.minusDays(1), null, true);

        log.info("Seeded {} users and {} leads", users.count(), leads.count());
    }

    /** Writes a back-dated activity trail that matches the lead's current stage. */
    private void seedHistory(Lead lead, User owner, User admin, Instant created, Instant now) {
        activity(lead, admin, ActivityType.LEAD_CREATED,
                "Created lead from " + lead.getSource().label() + ", owned by " + owner.getName(), created);
        if (lead.getStage() == LeadStage.NEW) {
            return;
        }
        LeadStage[] path = {LeadStage.NEW, LeadStage.CONTACTED, LeadStage.QUALIFIED, LeadStage.PROPOSAL_SENT};
        int targetIdx = switch (lead.getStage()) {
            case CONTACTED -> 1;
            case QUALIFIED -> 2;
            case PROPOSAL_SENT, WON -> 3;
            case LOST -> 1;
            default -> 0;
        };
        long span = Duration.between(created, now).toMinutes();
        int steps = targetIdx + (lead.getStage().isTerminal() ? 1 : 0);
        for (int i = 1; i <= targetIdx; i++) {
            Instant at = created.plus(Duration.ofMinutes(span * i / (steps + 1)));
            activity(lead, owner, ActivityType.STAGE_CHANGED,
                    "Moved from " + path[i - 1].label() + " to " + path[i].label(), at);
        }
        if (lead.getStage().isTerminal()) {
            String msg = "Moved from " + path[targetIdx].label() + " to " + lead.getStage().label()
                    + (lead.getStage() == LeadStage.LOST ? " · Reason: " + lead.getLostReason() : "");
            activity(lead, owner, ActivityType.STAGE_CHANGED, msg, lead.getClosedAt());
        }
    }

    private void activity(Lead lead, User actor, ActivityType type, String message, Instant at) {
        Activity a = new Activity(lead, actor, type, message);
        a.setCreatedAt(at);
        activities.save(a);
    }

    private void followUp(List<Lead> all, String leadName, String title, LocalDate due, User assignee,
                          boolean completed) {
        Lead lead = all.stream().filter(l -> l.getName().equals(leadName)).findFirst().orElseThrow();
        FollowUp f = new FollowUp(lead, title, due, assignee == null ? lead.getOwner() : assignee);
        f.setCompleted(completed);
        followUps.save(f);
    }
}
