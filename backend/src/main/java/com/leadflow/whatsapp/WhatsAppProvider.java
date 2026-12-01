package com.leadflow.whatsapp;

import com.leadflow.domain.WhatsAppMessage.Status;

/**
 * Sends WhatsApp messages to leads. Two implementations:
 * <ul>
 *   <li>{@link DemoWhatsAppProvider} — the default. Stores the message in LeadFlow only and reports
 *       status DEMO; nothing is delivered to WhatsApp.</li>
 *   <li>{@link CloudApiWhatsAppProvider} — WhatsApp Business Cloud API (Meta). Used automatically when
 *       LEADFLOW_WHATSAPP_ACCESS_TOKEN and LEADFLOW_WHATSAPP_PHONE_NUMBER_ID are set on the server.</li>
 * </ul>
 * Credentials live only in server environment variables; the React app only ever calls LeadFlow's API.
 */
public interface WhatsAppProvider {

    /** "demo" or "cloud-api". */
    String id();

    /** True when messages are really sent to WhatsApp. */
    boolean live();

    /** @param toDigits international number, digits only (see {@link WhatsAppPhone#normalize}) */
    SendResult send(String toDigits, String body);

    record SendResult(Status status, String providerMessageId, String error) {
    }
}
