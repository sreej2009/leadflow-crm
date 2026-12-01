package com.leadflow.web.dto;

import com.leadflow.domain.LeadStage;
import com.leadflow.web.dto.FollowUpDtos.FollowUpDto;
import com.leadflow.web.dto.LeadDtos.LeadDto;

import java.math.BigDecimal;
import java.util.List;

public final class DashboardDtos {

    private DashboardDtos() {
    }

    public record StageSummary(LeadStage stage, long count, BigDecimal totalValue) {
    }

    public record DashboardDto(
            long totalLeads,
            long openLeads,
            BigDecimal openPipelineValue,
            BigDecimal wonValueThisMonth,
            long wonCountThisMonth,
            long overdueFollowUps,
            long dueTodayFollowUps,
            List<StageSummary> stages,
            List<ActivityDto> recentActivity,
            List<FollowUpDto> upcomingFollowUps) {
    }

    public record PipelineColumn(LeadStage stage, long count, BigDecimal totalValue, List<LeadDto> leads) {
    }
}
