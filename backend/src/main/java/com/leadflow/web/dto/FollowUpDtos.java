package com.leadflow.web.dto;

import com.leadflow.domain.FollowUp;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;

public final class FollowUpDtos {

    private FollowUpDtos() {
    }

    /** Derived, time-relative status so every client classifies follow-ups identically. */
    public enum FollowUpStatus {
        OVERDUE, DUE_TODAY, UPCOMING, COMPLETED;

        public static FollowUpStatus of(FollowUp f, LocalDate today) {
            if (f.isCompleted()) return COMPLETED;
            if (f.getDueDate().isBefore(today)) return OVERDUE;
            if (f.getDueDate().isEqual(today)) return DUE_TODAY;
            return UPCOMING;
        }
    }

    public record CreateFollowUpRequest(
            @NotBlank(message = "Title is required") @Size(max = 200, message = "Title must be at most 200 characters")
            String title,
            @NotNull(message = "Due date is required")
            LocalDate dueDate,
            /* Optional; defaults to the lead owner. */
            Long assigneeId) {
    }

    /**
     * Partial update: every field is optional and only the ones sent are changed.
     * `{ "completed": true }` keeps working exactly as before.
     */
    public record UpdateFollowUpRequest(
            Boolean completed,
            @Size(min = 1, max = 200, message = "Title must be 1–200 characters") String title,
            LocalDate dueDate,
            Long assigneeId) {

        public boolean isEmpty() {
            return completed == null && title == null && dueDate == null && assigneeId == null;
        }
    }

    public record FollowUpDto(
            Long id,
            Long leadId,
            String leadName,
            String leadCompany,
            String leadPhone,
            String title,
            LocalDate dueDate,
            UserDto assignee,
            boolean completed,
            Instant completedAt,
            FollowUpStatus status) {

        public static FollowUpDto from(FollowUp f, LocalDate today) {
            return new FollowUpDto(f.getId(), f.getLead().getId(), f.getLead().getName(), f.getLead().getCompany(), f.getLead().getPhone(),
                    f.getTitle(), f.getDueDate(), UserDto.from(f.getAssignee()), f.isCompleted(), f.getCompletedAt(),
                    FollowUpStatus.of(f, today));
        }
    }
}
