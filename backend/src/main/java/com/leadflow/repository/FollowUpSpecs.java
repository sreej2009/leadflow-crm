package com.leadflow.repository;

import com.leadflow.domain.FollowUp;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDate;

public final class FollowUpSpecs {

    private FollowUpSpecs() {
    }

    /** Follow-ups visible to a user = follow-ups on leads they own. Null means "everyone" (admin). */
    public static Specification<FollowUp> onLeadsOwnedBy(Long ownerId) {
        return ownerId == null ? null
                : (root, q, cb) -> cb.equal(root.get("lead").get("owner").get("id"), ownerId);
    }

    public static Specification<FollowUp> completed(boolean completed) {
        return (root, q, cb) -> cb.equal(root.get("completed"), completed);
    }

    public static Specification<FollowUp> dueBefore(LocalDate date) {
        return (root, q, cb) -> cb.lessThan(root.get("dueDate"), date);
    }

    public static Specification<FollowUp> dueOn(LocalDate date) {
        return (root, q, cb) -> cb.equal(root.get("dueDate"), date);
    }

    public static Specification<FollowUp> dueAfter(LocalDate date) {
        return (root, q, cb) -> cb.greaterThan(root.get("dueDate"), date);
    }
}
