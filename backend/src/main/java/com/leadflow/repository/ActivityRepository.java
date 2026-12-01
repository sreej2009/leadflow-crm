package com.leadflow.repository;

import com.leadflow.domain.Activity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ActivityRepository extends JpaRepository<Activity, Long> {

    @EntityGraph(attributePaths = {"actor", "lead"})
    List<Activity> findByLeadIdOrderByCreatedAtDescIdDesc(Long leadId);

    @Query("""
            select a from Activity a
            join fetch a.lead l
            left join fetch a.actor
            where (:ownerId is null or l.owner.id = :ownerId)
            order by a.createdAt desc, a.id desc
            """)
    List<Activity> findRecent(@Param("ownerId") Long ownerId, Pageable pageable);

    @Modifying
    @Query("delete from Activity a where a.lead.id = :leadId")
    void deleteByLeadId(@Param("leadId") Long leadId);
}
