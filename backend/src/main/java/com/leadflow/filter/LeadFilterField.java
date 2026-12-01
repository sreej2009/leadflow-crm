package com.leadflow.filter;

import java.util.List;

import static com.leadflow.filter.FilterOperator.*;

/**
 * Every field a lead can be filtered on, with its value type and the operators that make sense
 * for it. Only real Lead data (plus follow-ups derived from the follow_ups table) is exposed.
 */
public enum LeadFilterField {
    NAME("Lead name", Type.TEXT, Ops.TEXT),
    COMPANY("Company", Type.TEXT, Ops.TEXT),
    EMAIL("Email", Type.TEXT, Ops.TEXT),
    PHONE("Phone", Type.TEXT, Ops.TEXT),
    SOURCE("Source", Type.ENUM, Ops.ENUM),
    STAGE("Stage", Type.ENUM, Ops.ENUM),
    OWNER("Owner", Type.ENUM, Ops.ENUM),
    EXPECTED_VALUE("Deal value", Type.NUMBER, Ops.NUMBER),
    CREATED_AT("Created date", Type.DATE, List.of(IS, BEFORE, AFTER, BETWEEN)),
    /** Due date of the lead's earliest open follow-up; empty when none is open. */
    NEXT_FOLLOW_UP("Next follow-up", Type.DATE, List.of(IS, BEFORE, AFTER, BETWEEN, IS_EMPTY, IS_NOT_EMPTY)),
    /** Whether the lead has an open follow-up in a given state (or none at all). */
    FOLLOW_UP_STATUS("Follow-up status", Type.ENUM, Ops.ENUM);

    public enum Type { TEXT, ENUM, NUMBER, DATE }

    private static final class Ops {
        static final List<FilterOperator> TEXT = List.of(CONTAINS, NOT_CONTAINS, EQUALS, NOT_EQUALS, STARTS_WITH, ENDS_WITH);
        static final List<FilterOperator> ENUM = List.of(IS, IS_NOT);
        static final List<FilterOperator> NUMBER = List.of(EQUALS, NOT_EQUALS, GT, GTE, LT, LTE, BETWEEN);
    }

    private final String label;
    private final Type type;
    private final List<FilterOperator> operators;

    LeadFilterField(String label, Type type, List<FilterOperator> operators) {
        this.label = label;
        this.type = type;
        this.operators = operators;
    }

    public String label() { return label; }
    public Type type() { return type; }
    public List<FilterOperator> operators() { return operators; }
}
