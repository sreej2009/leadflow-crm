package com.leadflow.ai;

import com.leadflow.ai.AiRequest.AiTask;

/**
 * Builds the prompt a live model would receive. Kept separate from any provider so the same context
 * reaches whichever backend is configured (and so the demo and a real model see identical input).
 */
public final class AiPromptBuilder {

    private AiPromptBuilder() {
    }

    public static String build(AiTask task, LeadContext c) {
        return build(task, c, null);
    }

    public static String build(AiTask task, LeadContext c, String draft) {
        String instruction = switch (task) {
            case NEXT_STEP -> "Recommend the single most useful next step for the sales rep, with a one-line reason "
                    + "and up to three concrete actions. Be specific to this lead; do not invent facts.";
            case FOLLOW_UP_EMAIL -> "Draft a short, professional follow-up email from the lead owner to the lead. "
                    + "Return a subject line and a plain-text body under 150 words. Do not invent facts or prices.";
            case WHATSAPP_MESSAGE -> "Draft a friendly WhatsApp follow-up message from the lead owner to the lead, "
                    + "under 60 words, plain text, no subject line. Do not invent facts or prices.";
            case WHATSAPP_SHORTER -> "Rewrite the current WhatsApp draft below so it is shorter (under 30 words) while keeping its "
                    + "meaning. Plain text. Do not add facts that are not in the draft or the lead context.";
            case WHATSAPP_PROFESSIONAL -> "Rewrite the current WhatsApp draft below in a more professional, courteous tone, "
                    + "under 70 words, plain text. Do not add facts that are not in the draft or the lead context.";
            case WHATSAPP_PROPOSAL -> "Draft a WhatsApp message following up on the proposal sent to this lead, under 60 words. "
                    + "If the stage shows no proposal has been sent, say so and write a general follow-up instead. Do not invent prices.";
            case WHATSAPP_OVERDUE -> "Draft a polite WhatsApp nudge for a lead who has not responded, referring to the overdue "
                    + "follow-up listed below if there is one. Under 60 words, plain text. Do not invent facts.";
        };
        StringBuilder p = new StringBuilder()
                .append("You are a sales assistant inside LeadFlow, a CRM. ").append(instruction).append("\n\n")
                .append("Lead: ").append(c.name()).append(" (").append(c.company()).append(")\n")
                .append("Email: ").append(c.email()).append(c.phone() != null ? " · Phone: " + c.phone() : "").append('\n')
                .append("Source: ").append(c.source()).append(" · Stage: ").append(c.stage().label())
                .append(c.daysInStage() != null ? " for " + c.daysInStage() + " day(s)" : "").append('\n')
                .append("Expected deal value: ").append(c.expectedValueText()).append('\n')
                .append("Owner: ").append(c.ownerName()).append('\n');
        if (c.lostReason() != null) p.append("Lost reason: ").append(c.lostReason()).append('\n');
        p.append("Open follow-ups: ");
        if (c.openFollowUps().isEmpty()) p.append("none\n");
        else c.openFollowUps().forEach(f -> p.append("\n - ").append(f.title()).append(" (due ").append(f.dueDate())
                .append(f.daysOverdue() > 0 ? ", " + f.daysOverdue() + " day(s) overdue" : "").append(')'));
        p.append("\nCompleted follow-ups: ").append(c.completedFollowUps().isEmpty() ? "none" : String.join("; ", c.completedFollowUps()));
        p.append("\nRecent history (newest first):");
        c.recentHistory().forEach(h -> p.append("\n - ").append(h));
        p.append("\nToday: ").append(c.today());
        if (draft != null && !draft.isBlank()) p.append("\n\nCurrent draft:\n").append(draft.trim());
        return p.toString();
    }
}
