package com.leadflow.whatsapp;

/**
 * Phone rules for WhatsApp: the number must be in international format (country code + number),
 * which is 8–15 digits once spaces, dashes, brackets and the leading "+" are removed (E.164).
 */
public final class WhatsAppPhone {

    private WhatsAppPhone() {
    }

    /** International digits (e.g. "14155550142"), or null when the number can't be used for WhatsApp. */
    public static String normalize(String phone) {
        if (phone == null) return null;
        String digits = phone.replaceAll("\\D", "");
        if (digits.startsWith("00")) digits = digits.substring(2); // 0044… → 44…
        return digits.length() >= 8 && digits.length() <= 15 ? digits : null;
    }

    public static boolean isValid(String phone) {
        return normalize(phone) != null;
    }

    /** wa.me click-to-chat link (fallback that opens WhatsApp; LeadFlow does not send anything). */
    public static String clickToChatUrl(String phone) {
        String digits = normalize(phone);
        return digits == null ? null : "https://wa.me/" + digits;
    }
}
