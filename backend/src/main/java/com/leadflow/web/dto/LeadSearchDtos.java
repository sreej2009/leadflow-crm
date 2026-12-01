package com.leadflow.web.dto;

import com.leadflow.domain.LeadSource;
import com.leadflow.domain.LeadStage;
import com.leadflow.filter.FilterCondition;
import com.leadflow.filter.MatchMode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class LeadSearchDtos {

    private LeadSearchDtos() {
    }

    /**
     * Body of POST /api/leads/search. The quick filters mirror GET /api/leads query params;
     * `match` + `conditions` are the advanced filters. Paging/sorting stay server-side.
     */
    public record LeadSearchRequest(
            @Size(max = 200) String q,
            LeadStage stage,
            Long ownerId,
            LeadSource source,
            MatchMode match,
            @Valid @Size(max = 20, message = "Use at most 20 filter conditions") List<FilterCondition> conditions,
            Integer page,
            Integer size,
            String sort,
            String dir) {
    }

    public record Option(String value, String label) {
    }

    /** Describes one filterable field so the UI only offers valid operators and values. */
    public record FilterFieldDto(String field, String label, String type, List<Option> operators, List<Option> options) {
    }
}
