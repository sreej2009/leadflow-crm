package com.leadflow.repository;

import com.leadflow.domain.FollowUp;
import com.leadflow.domain.User;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface FollowUpRepository extends JpaRepository<FollowUp, Long>, JpaSpecificationExecutor<FollowUp> {

    @Override
    @EntityGraph(attributePaths = {"lead", "lead.owner", "assignee"})
    List<FollowUp> findAll(Specification<FollowUp> spec, Sort sort);

    @EntityGraph(attributePaths = {"lead", "lead.owner", "assignee"})
    Optional<FollowUp> findWithLeadById(Long id);

    @EntityGraph(attributePaths = {"lead", "assignee"})
    List<FollowUp> findByLeadIdOrderByCompletedAscDueDateAsc(Long leadId);

    @Modifying
    @Query("delete from FollowUp f where f.lead.id = :leadId")
    void deleteByLeadId(@Param("leadId") Long leadId);

    @Modifying
    @Query("""
            update FollowUp f set f.assignee = :newAssignee
            where f.lead.id = :leadId and f.assignee = :oldAssignee and f.completed = false
            """)
    int reassignOpen(@Param("leadId") Long leadId,
                     @Param("oldAssignee") User oldAssignee,
                     @Param("newAssignee") User newAssignee);
}
