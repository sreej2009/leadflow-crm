package com.leadflow.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

/**
 * Internal team chat: one message between two LeadFlow users. A conversation is simply all messages
 * between the same pair of users. Separate from WhatsApp, which talks to external leads.
 */
@Entity
@Table(name = "chat_messages", indexes = {
        @Index(name = "idx_chat_pair", columnList = "sender_id, recipient_id"),
        @Index(name = "idx_chat_unread", columnList = "recipient_id, read_at")
})
public class ChatMessage {

    public enum Kind { TEXT, LEAD, PROJECT }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id", nullable = false)
    private User sender;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recipient_id", nullable = false)
    private User recipient;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private Kind kind;

    /** Text, or the optional note sent with a shared card. */
    @Column(length = 2000)
    private String body;

    @Convert(converter = ChatCardConverter.class)
    @Column(length = 2000)
    private ChatCard card;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "read_at")
    private Instant readAt;

    protected ChatMessage() {
    }

    public ChatMessage(User sender, User recipient, Kind kind, String body, ChatCard card) {
        this.sender = sender;
        this.recipient = recipient;
        this.kind = kind;
        this.body = body;
        this.card = card;
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public User getSender() { return sender; }
    public User getRecipient() { return recipient; }
    public Kind getKind() { return kind; }
    public String getBody() { return body; }
    public ChatCard getCard() { return card; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getReadAt() { return readAt; }
}
