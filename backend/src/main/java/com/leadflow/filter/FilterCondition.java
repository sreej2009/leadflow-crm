package com.leadflow.filter;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** One "[field] [operator] [value]" row. `value2` is only used by BETWEEN. Values arrive as strings. */
public record FilterCondition(
        @NotNull(message = "Each condition needs a field") LeadFilterField field,
        @NotNull(message = "Each condition needs an operator") FilterOperator operator,
        @Size(max = 200, message = "Filter values must be at most 200 characters") String value,
        @Size(max = 200, message = "Filter values must be at most 200 characters") String value2) {
}
