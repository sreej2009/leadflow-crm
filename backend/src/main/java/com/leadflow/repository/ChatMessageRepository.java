package com.leadflow.repository;

import com.leadflow.domain.ChatMessage;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {

    /** Messages between two users, newest first. */
    @EntityGraph(attributePaths = {"sender", "recipient"})
    @Query("select m from ChatMessage m where (m.sender.id = :a and m.recipient.id = :b) "
            + "or (m.sender.id = :b and m.recipient.id = :a) order by m.createdAt desc, m.id desc")
    List<ChatMessage> findThread(@Param("a") Long a, @Param("b") Long b, Pageable page);

    long countByRecipientIdAndReadAtIsNull(Long recipientId);

    long countBySenderIdAndRecipientIdAndReadAtIsNull(Long senderId, Long recipientId);

    @Modifying
    @Query("update ChatMessage m set m.readAt = :now where m.sender.id = :other and m.recipient.id = :me and m.readAt is null")
    int markRead(@Param("me") Long me, @Param("other") Long other, @Param("now") Instant now);
}
