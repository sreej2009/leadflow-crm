package com.leadflow.ai;

/**
 * Pluggable text-generation backend for the AI assistant.
 *
 * The app ships with {@link DemoAiProvider} (deterministic, no network, clearly labelled "demo").
 * To connect a real model, add another implementation as a Spring bean marked {@code @Primary}
 * (for example enabled with {@code @ConditionalOnProperty("leadflow.ai.api-key")}), send
 * {@link AiRequest#prompt()} to the model, and keep the API key in an environment variable read on the
 * server only. The frontend never sees provider credentials: it only calls /api/leads/{id}/ai/*.
 */
public interface AiProvider {

    /** Short identifier shown in the UI, e.g. "demo". */
    String id();

    /** True when output comes from a real model; false for the built-in demo provider. */
    boolean live();

    AiOutput generate(AiRequest request);

    record AiOutput(String title, String subject, String content) {
    }
}
