package com.leadflow.service;

import com.leadflow.csv.Csv;
import com.leadflow.domain.FollowUp;
import com.leadflow.domain.Lead;
import com.leadflow.repository.FollowUpRepository;
import com.leadflow.web.dto.LeadSearchDtos.LeadSearchRequest;
import com.leadflow.web.error.ApiException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/**
 * CSV export of the leads the caller can see, with the same filters as the Leads page. It goes
 * through LeadService.search, so ownership scoping and advanced filters are applied server-side
 * exactly as for the list; the client cannot widen what is exported.
 */
@Service
@Transactional(readOnly = true)
public class LeadExportService {

    static final int MAX_EXPORT_ROWS = 10_000;

    static final List<String> HEADER = List.of(
            "Lead Name", "Company", "Email", "Phone", "Source", "Expected Deal Value (INR)", "Stage", "Owner",
            "Owner Email", "Next Follow-up", "Open Follow-ups", "Lost Reason", "Created Date", "Updated Date", "Closed Date");

    private final LeadService leadService;
    private final FollowUpRepository followUps;
    private final Clock clock;

    public LeadExportService(LeadService leadService, FollowUpRepository followUps, Clock clock) {
        this.leadService = leadService;
        this.followUps = followUps;
        this.clock = clock;
    }

    public record Export(byte[] csv, int rows, String filename) {
    }

    public Export export(LeadSearchRequest req, Sort sort) {
        Page<Lead> page = leadService.search(req.q(), req.stage(), req.ownerId(), req.source(),
                req.match(), req.conditions(), PageRequest.of(0, MAX_EXPORT_ROWS + 1, sort));
        if (page.getTotalElements() > MAX_EXPORT_ROWS) {
            throw ApiException.businessRule("Too many leads to export (" + page.getTotalElements()
                    + "). Narrow the filters to " + MAX_EXPORT_ROWS + " or fewer.");
        }
        List<Lead> rows = page.getContent();

        Map<Long, List<FollowUp>> open = rows.isEmpty() ? Map.of()
                : followUps.findOpenForLeads(rows.stream().map(Lead::getId).toList()).stream()
                .collect(Collectors.groupingBy(f -> f.getLead().getId(), LinkedHashMap::new, Collectors.toList()));

        ZoneId zone = clock.getZone();
        DateTimeFormatter dateTime = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(zone);
        StringBuilder out = new StringBuilder("﻿"); // BOM so Excel opens UTF-8 (₹, names) correctly
        out.append(Csv.row(HEADER));
        for (Lead l : rows) {
            List<FollowUp> fus = open.getOrDefault(l.getId(), List.of());
            out.append(Csv.row(List.of(
                    l.getName(),
                    l.getCompany(),
                    l.getEmail(),
                    nz(l.getPhone()),
                    l.getSource().label(),
                    l.getExpectedValue().stripTrailingZeros().toPlainString(), // machine-readable number
                    l.getStage().label(),
                    l.getOwner().getName(),
                    l.getOwner().getEmail(),
                    fus.isEmpty() ? "" : fus.get(0).getDueDate().toString(),
                    String.valueOf(fus.size()),
                    nz(l.getLostReason()),
                    format(dateTime, l.getCreatedAt()),
                    format(dateTime, l.getUpdatedAt()),
                    format(dateTime, l.getClosedAt()))));
        }
        String filename = "leadflow-leads-" + java.time.LocalDate.now(clock) + ".csv";
        return new Export(out.toString().getBytes(StandardCharsets.UTF_8), rows.size(), filename);
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }

    private static String format(DateTimeFormatter f, Instant i) {
        return i == null ? "" : f.format(i);
    }
}
