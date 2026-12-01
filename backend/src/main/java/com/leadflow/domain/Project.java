package com.leadflow.domain;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Delivery project created automatically when a lead is marked Won. One project per lead
 * (unique lead_id), so re-processing a won lead can never create a duplicate.
 */
@Entity
@Table(name = "projects", uniqueConstraints = @UniqueConstraint(name = "uk_project_lead", columnNames = "lead_id"))
public class Project {

    public enum Status { ACTIVE, COMPLETED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lead_id", nullable = false)
    private Lead lead;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(nullable = false)
    private String company;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private Status status = Status.ACTIVE;

    @OneToMany(mappedBy = "project", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position ASC")
    private List<ProjectTask> tasks = new ArrayList<>();

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected Project() {
    }

    public Project(Lead lead, String name, User owner) {
        this.lead = lead;
        this.name = name;
        this.company = lead.getCompany();
        this.owner = owner;
    }

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
    }

    public void addTask(String title) {
        tasks.add(new ProjectTask(this, title, tasks.size() + 1));
    }

    /** Completed when every checklist item is done; reopening an item makes it active again. */
    public void refreshStatus() {
        status = !tasks.isEmpty() && tasks.stream().allMatch(ProjectTask::isDone) ? Status.COMPLETED : Status.ACTIVE;
    }

    public Long getId() { return id; }
    public Lead getLead() { return lead; }
    public String getName() { return name; }
    public String getCompany() { return company; }
    public User getOwner() { return owner; }
    public void setOwner(User owner) { this.owner = owner; }
    public Status getStatus() { return status; }
    public List<ProjectTask> getTasks() { return tasks; }
    public Instant getCreatedAt() { return createdAt; }
}
