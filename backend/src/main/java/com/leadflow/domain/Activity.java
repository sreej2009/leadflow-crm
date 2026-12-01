package com.leadflow.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.List;

/** Immutable audit entry describing something that happened to a lead. */
@Entity
@Table(name = "activities", indexes = @Index(name = "idx_activity_lead", columnList = "lead_id"))
public class Activity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lead_id", nullable = false)
    private Lead lead;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "actor_id")
    private User actor;

    /* Stored as VARCHAR (not a native DB enum) so new event types can be added without a column change. */
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 30)
    private ActivityType type;

    @Column(nullable = false, length = 1000)
    private String message;

    /** Structured before/after values for LEAD_UPDATED events; empty for other events and older rows. */
    @Convert(converter = FieldChangesConverter.class)
    @Column(length = 4000)
    private List<FieldChange> changes = List.of();

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected Activity() {
    }

    public Activity(Lead lead, User actor, ActivityType type, String message) {
        this(lead, actor, type, message, List.of());
    }

    public Activity(Lead lead, User actor, ActivityType type, String message, List<FieldChange> changes) {
        this.lead = lead;
        this.actor = actor;
        this.type = type;
        this.message = message;
        this.changes = changes == null ? List.of() : List.copyOf(changes);
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    /** Used by the seeder to create a believable history. */
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Long getId() { return id; }
    public Lead getLead() { return lead; }
    public User getActor() { return actor; }
    public ActivityType getType() { return type; }
    public String getMessage() { return message; }
    public List<FieldChange> getChanges() { return changes == null ? List.of() : changes; }
    public Instant getCreatedAt() { return createdAt; }
}
