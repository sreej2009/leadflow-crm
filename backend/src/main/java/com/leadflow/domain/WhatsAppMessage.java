package com.leadflow.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

/**
 * One WhatsApp message between a LeadFlow user and an external lead. Kept per lead (not per user)
 * and completely separate from internal team chat.
 */
@Entity
@Table(name = "whatsapp_messages", indexes = {
        @Index(name = "idx_wa_lead", columnList = "lead_id"),
        @Index(name = "idx_wa_provider_id", columnList = "provider_message_id")
})
public class WhatsAppMessage {

    public enum Direction { OUTBOUND, INBOUND }

    /**
     * DEMO = stored by the demo provider only, never sent to WhatsApp.
     * SENT/DELIVERED/READ/FAILED come from the real provider; RECEIVED is an inbound message.
     */
    public enum Status { DEMO, SENT, DELIVERED, READ, FAILED, RECEIVED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lead_id", nullable = false)
    private Lead lead;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 10)
    private Direction direction;

    @Column(nullable = false, length = 4096)
    private String body;

    /** The lead's number in international digits (e.g. 14155550142). */
    @Column(nullable = false, length = 20)
    private String phone;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 12)
    private Status status;

    /** "demo" or "cloud-api". */
    @Column(nullable = false, length = 20)
    private String provider;

    @Column(name = "provider_message_id", length = 128)
    private String providerMessageId;

    @Column(length = 500)
    private String error;

    /** LeadFlow user who sent it (null for inbound messages). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sent_by_id")
    private User sentBy;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected WhatsAppMessage() {
    }

    public WhatsAppMessage(Lead lead, Direction direction, String body, String phone, Status status,
                           String provider, String providerMessageId, String error, User sentBy) {
        this.lead = lead;
        this.direction = direction;
        this.body = body;
        this.phone = phone;
        this.status = status;
        this.provider = provider;
        this.providerMessageId = providerMessageId;
        this.error = error;
        this.sentBy = sentBy;
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public void setStatus(Status status) { this.status = status; }

    public Long getId() { return id; }
    public Lead getLead() { return lead; }
    public Direction getDirection() { return direction; }
    public String getBody() { return body; }
    public String getPhone() { return phone; }
    public Status getStatus() { return status; }
    public String getProvider() { return provider; }
    public String getProviderMessageId() { return providerMessageId; }
    public String getError() { return error; }
    public User getSentBy() { return sentBy; }
    public Instant getCreatedAt() { return createdAt; }
}
