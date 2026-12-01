package com.leadflow.filter;

import com.leadflow.domain.FollowUp;
import com.leadflow.domain.Lead;
import com.leadflow.domain.LeadSource;
import com.leadflow.domain.LeadStage;
import com.leadflow.web.error.ApiException;
import jakarta.persistence.criteria.*;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Translates advanced filter conditions into a JPA Specification, so filtering runs in the
 * database alongside paging and sorting. Values are parsed and validated eagerly here (clear
 * 400 errors), then passed to the Criteria API as bound parameters, never concatenated into SQL.
 *
 * Ownership scoping is NOT done here: LeadService always ANDs the caller's scope around the
 * result, so an ANY-match can never widen what a sales rep is allowed to see.
 */
public final class LeadFilterSpecs {

    public static final int MAX_CONDITIONS = 20;

    /** Follow-up status values accepted by FOLLOW_UP_STATUS. */
    public enum FollowUpState { OVERDUE, DUE_TODAY, UPCOMING, NONE }

    private LeadFilterSpecs() {
    }

    /** Returns null when there are no conditions (no extra filtering). Throws 400 on invalid input. */
    public static Specification<Lead> build(MatchMode match, List<FilterCondition> conditions, LocalDate today, ZoneId zone) {
        if (conditions == null || conditions.isEmpty()) {
            return null;
        }
        if (conditions.size() > MAX_CONDITIONS) {
            throw ApiException.badRequest("Use at most " + MAX_CONDITIONS + " filter conditions.");
        }
        List<Specification<Lead>> parts = new ArrayList<>();
        for (int i = 0; i < conditions.size(); i++) {
            parts.add(compile(conditions.get(i), i + 1, today, zone));
        }
        boolean any = match == MatchMode.ANY;
        return (root, query, cb) -> {
            Predicate[] predicates = parts.stream().map(p -> p.toPredicate(root, query, cb)).toArray(Predicate[]::new);
            return any ? cb.or(predicates) : cb.and(predicates);
        };
    }

    // ---------------------------------------------------------------- per-condition compilation

    private static Specification<Lead> compile(FilterCondition c, int n, LocalDate today, ZoneId zone) {
        if (c == null || c.field() == null || c.operator() == null) {
            throw invalid(n, "choose a field and an operator.");
        }
        LeadFilterField field = c.field();
        FilterOperator op = c.operator();
        if (!field.operators().contains(op)) {
            throw invalid(n, "\"" + op.label() + "\" can't be used with " + field.label() + ".");
        }
        if (op.needsValue() && isBlank(c.value())) {
            throw invalid(n, "enter a value for " + field.label() + ".");
        }
        if (op == FilterOperator.BETWEEN && isBlank(c.value2())) {
            throw invalid(n, "enter both values for \"between\".");
        }
        return switch (field.type()) {
            case TEXT -> text(field, op, c.value().trim().toLowerCase(Locale.ROOT));
            case ENUM -> enumeration(field, op, c.value().trim(), n, today);
            case NUMBER -> number(op, decimal(c.value(), n), op == FilterOperator.BETWEEN ? decimal(c.value2(), n) : null, n);
            case DATE -> field == LeadFilterField.CREATED_AT
                    ? createdAt(op, date(c.value(), n), op == FilterOperator.BETWEEN ? date(c.value2(), n) : null, zone, n)
                    : nextFollowUp(op, op.needsValue() ? date(c.value(), n) : null,
                    op == FilterOperator.BETWEEN ? date(c.value2(), n) : null, n);
        };
    }

    private static Specification<Lead> text(LeadFilterField field, FilterOperator op, String value) {
        String escaped = value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return (root, q, cb) -> {
            // Phone is optional: treat a missing phone as "" so "does not contain" still matches it.
            Expression<String> raw = field == LeadFilterField.PHONE
                    ? cb.coalesce(root.get("phone"), "")
                    : root.get(field.name().toLowerCase(Locale.ROOT)); // NAME/COMPANY/EMAIL map 1:1 to attributes
            Expression<String> col = cb.lower(raw);
            return switch (op) {
                case CONTAINS -> cb.like(col, "%" + escaped + "%", '\\');
                case NOT_CONTAINS -> cb.notLike(col, "%" + escaped + "%", '\\');
                case STARTS_WITH -> cb.like(col, escaped + "%", '\\');
                case ENDS_WITH -> cb.like(col, "%" + escaped, '\\');
                case EQUALS -> cb.equal(col, value);
                case NOT_EQUALS -> cb.notEqual(col, value);
                default -> throw new IllegalStateException(op.name());
            };
        };
    }

    private static Specification<Lead> enumeration(LeadFilterField field, FilterOperator op, String value, int n, LocalDate today) {
        boolean negate = op == FilterOperator.IS_NOT;
        return switch (field) {
            case STAGE -> {
                LeadStage stage = parseEnum(LeadStage.class, value, n, "stage");
                yield (root, q, cb) -> negate ? cb.notEqual(root.get("stage"), stage) : cb.equal(root.get("stage"), stage);
            }
            case SOURCE -> {
                LeadSource source = parseEnum(LeadSource.class, value, n, "source");
                yield (root, q, cb) -> negate ? cb.notEqual(root.get("source"), source) : cb.equal(root.get("source"), source);
            }
            case OWNER -> {
                long ownerId;
                try {
                    ownerId = Long.parseLong(value);
                } catch (NumberFormatException e) {
                    throw invalid(n, "choose a valid owner.");
                }
                yield (root, q, cb) -> negate
                        ? cb.notEqual(root.get("owner").get("id"), ownerId)
                        : cb.equal(root.get("owner").get("id"), ownerId);
            }
            case FOLLOW_UP_STATUS -> {
                FollowUpState state = parseEnum(FollowUpState.class, value, n, "follow-up status");
                yield (root, q, cb) -> {
                    Predicate p = state == FollowUpState.NONE
                            ? cb.not(cb.exists(openFollowUps(root, q, cb, null, today)))
                            : cb.exists(openFollowUps(root, q, cb, state, today));
                    return negate ? cb.not(p) : p;
                };
            }
            default -> throw new IllegalStateException(field.name());
        };
    }

    private static Specification<Lead> number(FilterOperator op, BigDecimal a, BigDecimal b, int n) {
        if (op == FilterOperator.BETWEEN && a.compareTo(b) > 0) {
            throw invalid(n, "the first value must be less than or equal to the second.");
        }
        return (root, q, cb) -> {
            Path<BigDecimal> v = root.get("expectedValue");
            return switch (op) {
                case EQUALS -> cb.equal(v, a);
                case NOT_EQUALS -> cb.notEqual(v, a);
                case GT -> cb.greaterThan(v, a);
                case GTE -> cb.greaterThanOrEqualTo(v, a);
                case LT -> cb.lessThan(v, a);
                case LTE -> cb.lessThanOrEqualTo(v, a);
                case BETWEEN -> cb.between(v, a, b);
                default -> throw new IllegalStateException(op.name());
            };
        };
    }

    /** createdAt is an Instant; a calendar day is [start of day, start of next day) in the server zone. */
    private static Specification<Lead> createdAt(FilterOperator op, LocalDate a, LocalDate b, ZoneId zone, int n) {
        if (op == FilterOperator.BETWEEN && a.isAfter(b)) {
            throw invalid(n, "the start date must be on or before the end date.");
        }
        Instant startA = a.atStartOfDay(zone).toInstant();
        Instant endA = a.plusDays(1).atStartOfDay(zone).toInstant();
        Instant endB = b == null ? null : b.plusDays(1).atStartOfDay(zone).toInstant();
        return (root, q, cb) -> {
            Path<Instant> v = root.get("createdAt");
            return switch (op) {
                case IS -> cb.and(cb.greaterThanOrEqualTo(v, startA), cb.lessThan(v, endA));
                case BEFORE -> cb.lessThan(v, startA);
                case AFTER -> cb.greaterThanOrEqualTo(v, endA);
                case BETWEEN -> cb.and(cb.greaterThanOrEqualTo(v, startA), cb.lessThan(v, endB));
                default -> throw new IllegalStateException(op.name());
            };
        };
    }

    /** Compares against MIN(due_date) of the lead's open follow-ups via a correlated subquery. */
    private static Specification<Lead> nextFollowUp(FilterOperator op, LocalDate a, LocalDate b, int n) {
        if (op == FilterOperator.BETWEEN && a.isAfter(b)) {
            throw invalid(n, "the start date must be on or before the end date.");
        }
        return (root, q, cb) -> {
            if (op == FilterOperator.IS_EMPTY) return cb.not(cb.exists(openFollowUps(root, q, cb, null, null)));
            if (op == FilterOperator.IS_NOT_EMPTY) return cb.exists(openFollowUps(root, q, cb, null, null));

            Subquery<LocalDate> next = q.subquery(LocalDate.class);
            Root<FollowUp> f = next.from(FollowUp.class);
            next.select(cb.least(f.<LocalDate>get("dueDate")))
                    .where(cb.equal(f.get("lead"), root), cb.isFalse(f.get("completed")));
            return switch (op) {
                case IS -> cb.equal(next, a);
                case BEFORE -> cb.lessThan(next, a);
                case AFTER -> cb.greaterThan(next, a);
                case BETWEEN -> cb.between(next, a, b);
                default -> throw new IllegalStateException(op.name());
            };
        };
    }

    /** Open follow-ups of the current lead, optionally narrowed to a due-date state. */
    private static Subquery<Long> openFollowUps(Root<Lead> root, CriteriaQuery<?> q, CriteriaBuilder cb,
                                                FollowUpState state, LocalDate today) {
        Subquery<Long> sq = q.subquery(Long.class);
        Root<FollowUp> f = sq.from(FollowUp.class);
        List<Predicate> where = new ArrayList<>(List.of(cb.equal(f.get("lead"), root), cb.isFalse(f.get("completed"))));
        if (state == FollowUpState.OVERDUE) where.add(cb.lessThan(f.get("dueDate"), today));
        if (state == FollowUpState.DUE_TODAY) where.add(cb.equal(f.get("dueDate"), today));
        if (state == FollowUpState.UPCOMING) where.add(cb.greaterThan(f.get("dueDate"), today));
        return sq.select(f.get("id")).where(where.toArray(Predicate[]::new));
    }

    // ---------------------------------------------------------------- parsing helpers

    private static BigDecimal decimal(String value, int n) {
        try {
            return new BigDecimal(value.trim().replace(",", ""));
        } catch (NumberFormatException e) {
            throw invalid(n, "\"" + value + "\" is not a valid amount.");
        }
    }

    private static LocalDate date(String value, int n) {
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException e) {
            throw invalid(n, "\"" + value + "\" is not a valid date (use YYYY-MM-DD).");
        }
    }

    private static <E extends Enum<E>> E parseEnum(Class<E> type, String value, int n, String what) {
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException e) {
            throw invalid(n, "\"" + value + "\" is not a valid " + what + ".");
        }
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static ApiException invalid(int n, String message) {
        return ApiException.badRequest("Filter condition " + n + ": " + message);
    }
}
