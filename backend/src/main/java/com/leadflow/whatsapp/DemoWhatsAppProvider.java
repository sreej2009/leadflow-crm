package com.leadflow.whatsapp;

import com.leadflow.domain.WhatsAppMessage.Status;

import java.util.UUID;

/**
 * Default provider when no WhatsApp Business credentials are configured. It never contacts WhatsApp:
 * the message is only recorded in LeadFlow with status DEMO, and the UI labels it "Demo mode — not delivered".
 */
public class DemoWhatsAppProvider implements WhatsAppProvider {

    @Override
    public String id() {
        return "demo";
    }

    @Override
    public boolean live() {
        return false;
    }

    @Override
    public SendResult send(String toDigits, String body) {
        return new SendResult(Status.DEMO, "demo-" + UUID.randomUUID(), null);
    }
}
