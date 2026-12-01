package com.leadflow.domain;

public enum LeadSource {
    WEBSITE,
    REFERRAL,
    COLD_CALL,
    OTHER;

    public String label() {
        return switch (this) {
            case WEBSITE -> "Website";
            case REFERRAL -> "Referral";
            case COLD_CALL -> "Cold Call";
            case OTHER -> "Other";
        };
    }
}
