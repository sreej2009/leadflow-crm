package com.leadflow.repository;

import com.leadflow.domain.Lead;
import com.leadflow.domain.LeadStage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface LeadRepository extends JpaRepository<Lead, Long>, JpaSpecificationExecutor<Lead> {

    @Override
    @EntityGraph(attributePaths = "owner")
    Page<Lead> findAll(Specification<Lead> spec, Pageable pageable);

    @Override
    @EntityGraph(attributePaths = "owner")
    List<Lead> findAll(Specification<Lead> spec, Sort sort);

    @EntityGraph(attributePaths = "owner")
    Optional<Lead> findWithOwnerById(Long id);

    boolean existsByEmailIgnoreCase(String email);

    @EntityGraph(attributePaths = "owner")
    List<Lead> findByStage(LeadStage stage);

    /** Leads with a phone number, used to match inbound WhatsApp messages to a lead. */
    List<Lead> findByPhoneIsNotNull();

    boolean existsByEmailIgnoreCaseAndIdNot(String email, Long id);

    @Query("""
            select new com.leadflow.repository.StageStat(l.stage, count(l), coalesce(sum(l.expectedValue), 0))
            from Lead l
            where (:ownerId is null or l.owner.id = :ownerId)
            group by l.stage
            """)
    List<StageStat> stageStats(@Param("ownerId") Long ownerId);

    @Query("""
            select coalesce(sum(l.expectedValue), 0) from Lead l
            where l.stage = :stage and l.closedAt >= :from
              and (:ownerId is null or l.owner.id = :ownerId)
            """)
    BigDecimal sumValueClosedSince(@Param("stage") LeadStage stage,
                                   @Param("from") Instant from,
                                   @Param("ownerId") Long ownerId);

    @Query("""
            select count(l) from Lead l
            where l.stage = :stage and l.closedAt >= :from
              and (:ownerId is null or l.owner.id = :ownerId)
            """)
    long countClosedSince(@Param("stage") LeadStage stage,
                          @Param("from") Instant from,
                          @Param("ownerId") Long ownerId);
}
