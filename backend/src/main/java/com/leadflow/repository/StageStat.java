package com.leadflow.repository;

import com.leadflow.domain.LeadStage;

import java.math.BigDecimal;

/** Aggregated lead count and value for one stage, computed in the database. */
public record StageStat(LeadStage stage, long count, BigDecimal totalValue) {
}
