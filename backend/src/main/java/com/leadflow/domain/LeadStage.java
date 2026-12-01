package com.leadflow.domain;

import java.util.EnumSet;
import java.util.Set;

/**
 * Pipeline stages and the allowed transitions between them.
 *
 * Workflow: NEW -> CONTACTED -> QUALIFIED -> PROPOSAL_SENT -> WON | LOST.
 * A lead may be marked LOST from any open stage; WON is only reachable from PROPOSAL_SENT.
 * WON and LOST are terminal.
 */
public enum LeadStage {
    NEW,
    CONTACTED,
    QUALIFIED,
    PROPOSAL_SENT,
    WON,
    LOST;

    public boolean isTerminal() {
        return this == WON || this == LOST;
    }

    public Set<LeadStage> allowedNext() {
        return switch (this) {
            case NEW -> EnumSet.of(CONTACTED, LOST);
            case CONTACTED -> EnumSet.of(QUALIFIED, LOST);
            case QUALIFIED -> EnumSet.of(PROPOSAL_SENT, LOST);
            case PROPOSAL_SENT -> EnumSet.of(WON, LOST);
            case WON, LOST -> EnumSet.noneOf(LeadStage.class);
        };
    }

    public boolean canTransitionTo(LeadStage target) {
        return allowedNext().contains(target);
    }

    public String label() {
        return switch (this) {
            case NEW -> "New";
            case CONTACTED -> "Contacted";
            case QUALIFIED -> "Qualified";
            case PROPOSAL_SENT -> "Proposal Sent";
            case WON -> "Won";
            case LOST -> "Lost";
        };
    }

    public static Set<LeadStage> openStages() {
        return EnumSet.of(NEW, CONTACTED, QUALIFIED, PROPOSAL_SENT);
    }
}
