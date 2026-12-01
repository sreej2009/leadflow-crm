package com.leadflow.web.dto;

import java.util.List;

public final class ImportDtos {

    private ImportDtos() {
    }

    /** One rejected row. `row` is the line number in the file (the header is line 1). */
    public record RowError(int row, String message) {
    }

    public record ImportResult(int totalRows, int imported, int failed, List<RowError> errors, List<Long> importedLeadIds) {
    }
}
