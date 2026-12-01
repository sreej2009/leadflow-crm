package com.leadflow.web.dto;

import com.leadflow.domain.Lead;
import com.leadflow.domain.LeadSource;
import com.leadflow.domain.LeadStage;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Set;

public final class LeadDtos {

    private LeadDtos() {
    }

    private static final String PHONE_PATTERN = "^$|^[+0-9()\\-.\\s]{6,25}$";

    public record CreateLeadRequest(
            @NotBlank(message = "Name is required") @Size(max = 120, message = "Name must be at most 120 characters")
            String name,
            @NotBlank(message = "Company is required") @Size(max = 120, message = "Company must be at most 120 characters")
            String company,
            @NotBlank(message = "Email is required") @Email(message = "Enter a valid email address") @Size(max = 160)
            String email,
            @Pattern(regexp = PHONE_PATTERN, message = "Enter a valid phone number")
            String phone,
            @NotNull(message = "Source is required")
            LeadSource source,
            @NotNull(message = "Expected deal value is required")
            @DecimalMin(value = "0.00", message = "Expected deal value cannot be negative")
            @Digits(integer = 12, fraction = 2, message = "Expected deal value is not a valid amount")
            BigDecimal expectedValue,
            /* Optional. Only an admin may set an owner other than themselves. */
            Long ownerId) {
    }

    public record UpdateLeadRequest(
            @NotBlank(message = "Name is required") @Size(max = 120, message = "Name must be at most 120 characters")
            String name,
            @NotBlank(message = "Company is required") @Size(max = 120, message = "Company must be at most 120 characters")
            String company,
            @NotBlank(message = "Email is required") @Email(message = "Enter a valid email address") @Size(max = 160)
            String email,
            @Pattern(regexp = PHONE_PATTERN, message = "Enter a valid phone number")
            String phone,
            @NotNull(message = "Source is required")
            LeadSource source,
            @NotNull(message = "Expected deal value is required")
            @DecimalMin(value = "0.00", message = "Expected deal value cannot be negative")
            @Digits(integer = 12, fraction = 2, message = "Expected deal value is not a valid amount")
            BigDecimal expectedValue) {
    }

    public record StageChangeRequest(
            @NotNull(message = "Target stage is required") LeadStage stage,
            @Size(max = 1000, message = "Reason must be at most 1000 characters") String lostReason) {
    }

    public record ReassignRequest(@NotNull(message = "New owner is required") Long ownerId) {
    }

    public record LeadDto(
            Long id,
            String name,
            String company,
            String email,
            String phone,
            LeadSource source,
            BigDecimal expectedValue,
            LeadStage stage,
            UserDto owner,
            String lostReason,
            Instant createdAt,
            Instant updatedAt,
            Instant closedAt,
            /* Lets the UI offer only legal moves without duplicating the workflow rules. */
            Set<LeadStage> allowedNextStages) {

        public static LeadDto from(Lead lead) {
            return new LeadDto(
                    lead.getId(), lead.getName(), lead.getCompany(), lead.getEmail(), lead.getPhone(),
                    lead.getSource(), lead.getExpectedValue(), lead.getStage(), UserDto.from(lead.getOwner()),
                    lead.getLostReason(), lead.getCreatedAt(), lead.getUpdatedAt(), lead.getClosedAt(),
                    lead.getStage().allowedNext());
        }
    }
}
