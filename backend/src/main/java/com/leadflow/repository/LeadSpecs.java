package com.leadflow.repository;

import com.leadflow.domain.Lead;
import com.leadflow.domain.LeadSource;
import com.leadflow.domain.LeadStage;
import org.springframework.data.jpa.domain.Specification;

/** Composable WHERE clauses for lead queries, so filtering and paging happen in the database. */
public final class LeadSpecs {

    private LeadSpecs() {
    }

    public static Specification<Lead> ownedBy(Long ownerId) {
        return ownerId == null ? null : (root, q, cb) -> cb.equal(root.get("owner").get("id"), ownerId);
    }

    public static Specification<Lead> hasStage(LeadStage stage) {
        return stage == null ? null : (root, q, cb) -> cb.equal(root.get("stage"), stage);
    }

    public static Specification<Lead> hasSource(LeadSource source) {
        return source == null ? null : (root, q, cb) -> cb.equal(root.get("source"), source);
    }

    /** Case-insensitive "contains" match on lead name, company, email or phone. */
    public static Specification<Lead> matches(String search) {
        if (search == null || search.isBlank()) {
            return null;
        }
        String pattern = "%" + escapeLike(search.trim().toLowerCase()) + "%";
        return (root, q, cb) -> cb.or(
                cb.like(cb.lower(root.get("name")), pattern, '\\'),
                cb.like(cb.lower(root.get("company")), pattern, '\\'),
                cb.like(cb.lower(root.get("email")), pattern, '\\'),
                cb.like(cb.lower(cb.coalesce(root.get("phone"), "")), pattern, '\\'));
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
