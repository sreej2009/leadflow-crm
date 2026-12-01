package com.leadflow.ai;

import com.leadflow.domain.LeadStage;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** Everything the assistant may use about one lead, already scoped to what the caller can see. */
public record LeadContext(
        String name,
        String company,
        String email,
        String phone,
        String source,
        BigDecimal expectedValue,
        String expectedValueText,
        LeadStage stage,
        String ownerName,
        String lostReason,
        Integer daysInStage,
        List<OpenFollowUp> openFollowUps,
        List<String> completedFollowUps,
        List<String> recentHistory,
        LocalDate today) {

    public record OpenFollowUp(String title, LocalDate dueDate, long daysOverdue) {
    }

    public String firstName() {
        String trimmed = name.trim();
        int space = trimmed.indexOf(' ');
        return space > 0 ? trimmed.substring(0, space) : trimmed;
    }
}
