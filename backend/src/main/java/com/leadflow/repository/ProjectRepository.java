package com.leadflow.repository;

import com.leadflow.domain.Project;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ProjectRepository extends JpaRepository<Project, Long> {

    boolean existsByLeadId(Long leadId);

    @EntityGraph(attributePaths = {"lead", "lead.owner", "owner", "tasks"})
    Optional<Project> findByLeadId(Long leadId);

    @EntityGraph(attributePaths = {"lead", "lead.owner", "owner", "tasks"})
    Optional<Project> findWithDetailsById(Long id);

    /** Projects visible to a user: those on leads they own (null scope = admin, everything). */
    @EntityGraph(attributePaths = {"lead", "lead.owner", "owner", "tasks"})
    @Query("""
            select p from Project p
            where (:ownerId is null or p.lead.owner.id = :ownerId)
            order by p.createdAt desc, p.id desc
            """)
    List<Project> findVisible(@Param("ownerId") Long ownerId);
}
