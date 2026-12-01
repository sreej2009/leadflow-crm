package com.leadflow.ai;

/**
 * What the assistant is asked to do, with the structured lead context and the fully assembled prompt
 * (system instructions + context) that a live model would receive. {@code draft} is the user's current
 * WhatsApp text for the rewrite tasks (shorter / more professional); it may be null.
 */
public record AiRequest(AiTask task, LeadContext context, String prompt, String draft) {

    public AiRequest(AiTask task, LeadContext context, String prompt) {
        this(task, context, prompt, null);
    }

    public enum AiTask {
        NEXT_STEP,
        FOLLOW_UP_EMAIL,
        WHATSAPP_MESSAGE,
        WHATSAPP_SHORTER,
        WHATSAPP_PROFESSIONAL,
        WHATSAPP_PROPOSAL,
        WHATSAPP_OVERDUE;

        public boolean whatsapp() {
            return name().startsWith("WHATSAPP_");
        }
    }
}
