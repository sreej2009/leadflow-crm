package com.leadflow.repository;

import com.leadflow.domain.SavedView;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SavedViewRepository extends JpaRepository<SavedView, Long> {

    List<SavedView> findByUserIdOrderByNameAsc(Long userId);

    Optional<SavedView> findByIdAndUserId(Long id, Long userId);

    boolean existsByUserIdAndNameIgnoreCase(Long userId, String name);

    boolean existsByUserIdAndNameIgnoreCaseAndIdNot(Long userId, String name, Long id);

    long countByUserId(Long userId);

    /**
     * Unsets the user's default view, except `keepId`. Bulk updates bypass the persistence context,
     * so the view being edited is excluded and changed through its managed entity instead.
     */
    @Modifying
    @Query("update SavedView v set v.defaultView = false where v.user.id = :userId and v.defaultView = true and v.id <> :keepId")
    void clearDefaultExcept(@Param("userId") Long userId, @Param("keepId") Long keepId);
}
