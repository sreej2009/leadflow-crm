package com.leadflow.domain;

import jakarta.persistence.*;

import java.time.Instant;

/** One item of a project's starter checklist. */
@Entity
@Table(name = "project_tasks", indexes = @Index(name = "idx_project_task_project", columnList = "project_id"))
public class ProjectTask {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false)
    private int position;

    @Column(nullable = false)
    private boolean done;

    private Instant completedAt;

    protected ProjectTask() {
    }

    ProjectTask(Project project, String title, int position) {
        this.project = project;
        this.title = title;
        this.position = position;
    }

    public Long getId() { return id; }
    public Project getProject() { return project; }
    public String getTitle() { return title; }
    public int getPosition() { return position; }
    public boolean isDone() { return done; }
    public Instant getCompletedAt() { return completedAt; }

    public void setDone(boolean done) {
        this.done = done;
        this.completedAt = done ? Instant.now() : null;
    }
}
