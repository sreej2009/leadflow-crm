package com.leadflow.ai;

/**
 * What the assistant is asked to do, with the structured lead context and the fully assembled prompt
 * (system instructions + context) that a live model would receive.
 */
public record AiRequest(AiTask task, LeadContext context, String prompt) {

    public enum AiTask { NEXT_STEP, FOLLOW_UP_EMAIL, WHATSAPP_MESSAGE }
}
