package com.leadflow.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.leadflow.service.WhatsAppService;
import com.leadflow.web.error.ApiException;
import com.leadflow.whatsapp.WhatsAppProperties;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

/**
 * Webhook for the WhatsApp Business Cloud API (inbound messages and delivery receipts).
 * Public by necessity (Meta calls it), so it is protected instead by:
 * <ul>
 *   <li>GET verification: Meta must echo LEADFLOW_WHATSAPP_VERIFY_TOKEN;</li>
 *   <li>POST signature: X-Hub-Signature-256 must be the HMAC-SHA256 of the raw body with LEADFLOW_WHATSAPP_APP_SECRET.</li>
 * </ul>
 * Without those variables (demo mode) both endpoints answer 404.
 */
@RestController
@RequestMapping("/api/whatsapp/webhook")
public class WhatsAppWebhookController {

    private final WhatsAppProperties props;
    private final WhatsAppService whatsApp;
    private final ObjectMapper json;

    public WhatsAppWebhookController(WhatsAppProperties props, WhatsAppService whatsApp, ObjectMapper json) {
        this.props = props;
        this.whatsApp = whatsApp;
        this.json = json;
    }

    @GetMapping
    public ResponseEntity<String> verify(@RequestParam(name = "hub.mode", required = false) String mode,
                                         @RequestParam(name = "hub.verify_token", required = false) String token,
                                         @RequestParam(name = "hub.challenge", required = false) String challenge) {
        requireConfigured();
        if ("subscribe".equals(mode) && token != null
                && MessageDigest.isEqual(token.getBytes(StandardCharsets.UTF_8), props.verifyToken().getBytes(StandardCharsets.UTF_8))) {
            return ResponseEntity.ok(challenge);
        }
        throw ApiException.forbidden("Webhook verification failed.");
    }

    @PostMapping
    public ResponseEntity<Void> receive(@RequestHeader(name = "X-Hub-Signature-256", required = false) String signature,
                                        @RequestBody byte[] rawBody) throws Exception {
        requireConfigured();
        if (!validSignature(rawBody, signature, props.appSecret())) {
            throw ApiException.forbidden("Invalid webhook signature.");
        }
        JsonNode root = json.readTree(rawBody);
        for (JsonNode entry : root.path("entry")) {
            for (JsonNode change : entry.path("changes")) {
                JsonNode value = change.path("value");
                for (JsonNode m : value.path("messages")) {
                    if ("text".equals(m.path("type").asText())) {
                        whatsApp.handleIncomingMessage(m.path("from").asText(null), m.path("text").path("body").asText(null),
                                m.path("id").asText(null));
                    }
                }
                for (JsonNode s : value.path("statuses")) {
                    whatsApp.handleStatusUpdate(s.path("id").asText(null), s.path("status").asText(null));
                }
            }
        }
        return ResponseEntity.ok().build(); // always 200 for a valid delivery so Meta doesn't retry
    }

    public static boolean validSignature(byte[] body, String header, String secret) throws Exception {
        if (header == null || !header.startsWith("sha256=") || secret == null || secret.isBlank()) return false;
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] expected = mac.doFinal(body);
        byte[] given;
        try {
            given = HexFormat.of().parseHex(header.substring("sha256=".length()));
        } catch (IllegalArgumentException e) {
            return false;
        }
        return MessageDigest.isEqual(expected, given);
    }

    private void requireConfigured() {
        if (!props.webhookConfigured()) throw ApiException.notFound("WhatsApp webhook is not configured.");
    }
}
