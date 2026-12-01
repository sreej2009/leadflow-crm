package com.leadflow.service;

import com.leadflow.domain.Lead;
import com.leadflow.domain.LeadStage;
import com.leadflow.repository.ActivityRepository;
import com.leadflow.repository.LeadRepository;
import com.leadflow.repository.StageStat;
import com.leadflow.security.CurrentUser;
import com.leadflow.web.dto.ActivityDto;
import com.leadflow.web.dto.DashboardDtos.DashboardDto;
import com.leadflow.web.dto.DashboardDtos.PipelineColumn;
import com.leadflow.web.dto.DashboardDtos.StageSummary;
import com.leadflow.web.dto.FollowUpDtos.FollowUpDto;
import com.leadflow.web.dto.FollowUpDtos.FollowUpStatus;
import com.leadflow.web.dto.LeadDtos.LeadDto;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class DashboardService {

    private final LeadRepository leads;
    private final ActivityRepository activities;
    private final LeadService leadService;
    private final FollowUpService followUpService;
    private final CurrentUser currentUser;
    private final Clock clock;

    public DashboardService(LeadRepository leads, ActivityRepository activities, LeadService leadService,
                            FollowUpService followUpService, CurrentUser currentUser, Clock clock) {
        this.leads = leads;
        this.activities = activities;
        this.leadService = leadService;
        this.followUpService = followUpService;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    public DashboardDto dashboard() {
        Long scope = currentUser.ownerScope();

        Map<LeadStage, StageStat> byStage = new EnumMap<>(LeadStage.class);
        leads.stageStats(scope).forEach(s -> byStage.put(s.stage(), s));

        List<StageSummary> stages = new ArrayList<>();
        long total = 0;
        long open = 0;
        BigDecimal openValue = BigDecimal.ZERO;
        for (LeadStage stage : LeadStage.values()) {
            StageStat s = byStage.getOrDefault(stage, new StageStat(stage, 0, BigDecimal.ZERO));
            stages.add(new StageSummary(stage, s.count(), s.totalValue()));
            total += s.count();
            if (!stage.isTerminal()) {
                open += s.count();
                openValue = openValue.add(s.totalValue());
            }
        }

        Instant monthStart = LocalDate.now(clock).withDayOfMonth(1).atStartOfDay(clock.getZone()).toInstant();
        BigDecimal wonValue = leads.sumValueClosedSince(LeadStage.WON, monthStart, scope);
        long wonCount = leads.countClosedSince(LeadStage.WON, monthStart, scope);

        List<ActivityDto> recent = activities.findRecent(scope, PageRequest.of(0, 8)).stream()
                .map(ActivityDto::from).toList();

        // Overdue + today + next upcoming, so the widget answers "what do I need to do next?"
        List<FollowUpDto> upcoming = followUpService.list(null).stream().limit(6).toList();

        return new DashboardDto(total, open, openValue, wonValue, wonCount,
                followUpService.countOpen(FollowUpStatus.OVERDUE),
                followUpService.countOpen(FollowUpStatus.DUE_TODAY),
                stages, recent, upcoming);
    }

    public List<PipelineColumn> pipeline(Long ownerId) {
        Map<LeadStage, List<LeadDto>> grouped = new EnumMap<>(LeadStage.class);
        for (LeadStage stage : LeadStage.values()) {
            grouped.put(stage, new ArrayList<>());
        }
        for (Lead lead : leadService.pipeline(ownerId)) {
            grouped.get(lead.getStage()).add(LeadDto.from(lead));
        }
        return grouped.entrySet().stream().map(e -> new PipelineColumn(
                e.getKey(),
                e.getValue().size(),
                e.getValue().stream().map(LeadDto::expectedValue).reduce(BigDecimal.ZERO, BigDecimal::add),
                e.getValue())).toList();
    }
}
