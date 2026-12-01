package com.leadflow.domain;

/**
 * One field edited on a lead, with its value before and after (display-ready strings;
 * null means the field was empty). Stored on the LEAD_UPDATED activity so the timeline can show
 * exactly what changed.
 */
public record FieldChange(String field, String label, String from, String to) {
}
