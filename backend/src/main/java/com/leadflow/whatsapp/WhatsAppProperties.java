package com.leadflow.whatsapp;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * WhatsApp Business Cloud API settings, bound from environment variables (never from source code):
 * <pre>
 * LEADFLOW_WHATSAPP_ACCESS_TOKEN     permanent/system-user access token      (enables real sending)
 * LEADFLOW_WHATSAPP_PHONE_NUMBER_ID  the WhatsApp Business phone number id   (enables real sending)
 * LEADFLOW_WHATSAPP_APP_SECRET       Meta app secret, verifies webhook signatures (inbound messages)
 * LEADFLOW_WHATSAPP_VERIFY_TOKEN     any string you choose; Meta echoes it when registering the webhook
 * LEADFLOW_WHATSAPP_API_VERSION      Graph API version (default v21.0)
 * </pre>
 */
@ConfigurationProperties(prefix = "leadflow.whatsapp")
public record WhatsAppProperties(String accessToken, String phoneNumberId, String appSecret, String verifyToken,
                                 String apiVersion) {

    public boolean sendingConfigured() {
        return notBlank(accessToken) && notBlank(phoneNumberId);
    }

    public boolean webhookConfigured() {
        return notBlank(appSecret) && notBlank(verifyToken);
    }

    public String apiVersionOrDefault() {
        return notBlank(apiVersion) ? apiVersion : "v21.0";
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }
}
