package com.leadflow.web.dto;

import java.time.Instant;

public final class AiDtos {

    private AiDtos() {
    }

    /**
     * mode = "DEMO" when produced by the built-in deterministic provider, "LIVE" for a real model.
     * subject is only set for emails.
     */
    public record AiResponse(String task, String mode, String provider, String title, String subject,
                             String content, Instant generatedAt) {
    }

    /** Optional body for the WhatsApp rewrite tasks: the user's current draft. */
    public record AiDraftRequest(String draft) {
    }
}
