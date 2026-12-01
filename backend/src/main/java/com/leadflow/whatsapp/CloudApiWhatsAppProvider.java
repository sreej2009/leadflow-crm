package com.leadflow.whatsapp;

import com.fasterxml.jackson.databind.JsonNode;
import com.leadflow.domain.WhatsAppMessage.Status;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.Map;

/**
 * WhatsApp Business Cloud API (Meta Graph API) provider.
 * POST https://graph.facebook.com/{version}/{phone-number-id}/messages with a bearer token.
 *
 * Note: WhatsApp only accepts free-form text inside the 24-hour customer-service window; outside it,
 * an approved message template must be used. Errors from the API are stored on the message as FAILED.
 * The access token is never logged or returned to the client.
 */
public class CloudApiWhatsAppProvider implements WhatsAppProvider {

    private static final Logger log = LoggerFactory.getLogger(CloudApiWhatsAppProvider.class);

    private final RestClient http;
    private final String path;

    public CloudApiWhatsAppProvider(WhatsAppProperties props) {
        this(props, RestClient.builder().baseUrl("https://graph.facebook.com"));
    }

    CloudApiWhatsAppProvider(WhatsAppProperties props, RestClient.Builder builder) {
        this.http = builder.defaultHeader("Authorization", "Bearer " + props.accessToken()).build();
        this.path = "/" + props.apiVersionOrDefault() + "/" + props.phoneNumberId() + "/messages";
    }

    @Override
    public String id() {
        return "cloud-api";
    }

    @Override
    public boolean live() {
        return true;
    }

    @Override
    public SendResult send(String toDigits, String body) {
        Map<String, Object> payload = Map.of(
                "messaging_product", "whatsapp",
                "recipient_type", "individual",
                "to", toDigits,
                "type", "text",
                "text", Map.of("preview_url", false, "body", body));
        try {
            JsonNode res = http.post().uri(path).contentType(MediaType.APPLICATION_JSON).body(payload)
                    .retrieve().body(JsonNode.class);
            String id = res == null ? null : res.path("messages").path(0).path("id").asText(null);
            return new SendResult(Status.SENT, id, null);
        } catch (RestClientResponseException e) {
            log.warn("WhatsApp Cloud API rejected a message: HTTP {}", e.getStatusCode().value());
            return new SendResult(Status.FAILED, null, "WhatsApp API error (HTTP " + e.getStatusCode().value() + ")");
        } catch (RuntimeException e) {
            log.warn("WhatsApp Cloud API unreachable: {}", e.getClass().getSimpleName());
            return new SendResult(Status.FAILED, null, "Could not reach the WhatsApp API");
        }
    }
}
