package com.leadflow.web.dto;

import com.leadflow.domain.Activity;
import com.leadflow.domain.ActivityType;
import com.leadflow.domain.FieldChange;

import java.time.Instant;
import java.util.List;

/**
 * `changes` lists field-level before/after values for lead edits (empty for other events and for
 * edits recorded before this field existed). `message` is unchanged and still human-readable.
 */
public record ActivityDto(Long id, Long leadId, String leadName, ActivityType type, String message,
                          String actorName, Instant createdAt, List<FieldChange> changes) {

    public static ActivityDto from(Activity a) {
        return new ActivityDto(a.getId(), a.getLead().getId(), a.getLead().getName(), a.getType(), a.getMessage(),
                a.getActor() == null ? "System" : a.getActor().getName(), a.getCreatedAt(), a.getChanges());
    }
}
