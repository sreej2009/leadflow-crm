package com.leadflow.web.dto;

import com.leadflow.domain.LeadSource;
import com.leadflow.domain.LeadStage;
import com.leadflow.filter.FilterCondition;
import com.leadflow.filter.MatchMode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class SavedViewDtos {

    private SavedViewDtos() {
    }

    /** What a view stores: the filters only. Applying it re-runs the query against current data. */
    public record ViewDefinition(
            MatchMode match,
            @Valid @Size(max = 20, message = "Use at most 20 filter conditions") List<FilterCondition> conditions,
            LeadStage stage,
            Long ownerId,
            LeadSource source,
            @Size(max = 200) String q) {
    }

    public record CreateViewRequest(
            @NotBlank(message = "View name is required") @Size(max = 80, message = "View name must be at most 80 characters")
            String name,
            boolean isDefault,
            @NotNull(message = "View filters are required") @Valid ViewDefinition definition) {
    }

    /** Rename and/or toggle default. Null fields are left unchanged. */
    public record UpdateViewRequest(
            @Size(min = 1, max = 80, message = "View name must be 1–80 characters") String name,
            Boolean isDefault) {
    }

    public record SavedViewDto(Long id, String name, boolean isDefault, ViewDefinition definition, Instant createdAt) {
    }
}
