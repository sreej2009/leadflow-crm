package com.leadflow.repository;

import com.leadflow.domain.WhatsAppMessage;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface WhatsAppMessageRepository extends JpaRepository<WhatsAppMessage, Long> {

    @EntityGraph(attributePaths = "sentBy")
    List<WhatsAppMessage> findByLeadIdOrderByCreatedAtAscIdAsc(Long leadId);

    Optional<WhatsAppMessage> findFirstByProviderMessageId(String providerMessageId);

    boolean existsByProviderMessageId(String providerMessageId);

    void deleteByLeadId(Long leadId);
}
