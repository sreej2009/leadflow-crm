package com.leadflow.domain;

import jakarta.persistence.*;

import java.time.Instant;

/**
 * A user's named lead filter. Stores only the filter definition (match mode, conditions and quick
 * filters) as JSON, never lead data, so a view always reflects the current leads when applied.
 */
@Entity
@Table(name = "saved_views", uniqueConstraints = @UniqueConstraint(name = "uk_saved_view_user_name", columnNames = {"user_id", "name"}))
public class SavedView {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 80)
    private String name;

    @Column(nullable = false, length = 8000)
    private String definitionJson;

    @Column(nullable = false)
    private boolean defaultView;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected SavedView() {
    }

    public SavedView(User user, String name, String definitionJson, boolean defaultView) {
        this.user = user;
        this.name = name;
        this.definitionJson = definitionJson;
        this.defaultView = defaultView;
    }

    @PrePersist
    void onCreate() {
        createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public User getUser() { return user; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDefinitionJson() { return definitionJson; }
    public void setDefinitionJson(String definitionJson) { this.definitionJson = definitionJson; }
    public boolean isDefaultView() { return defaultView; }
    public void setDefaultView(boolean defaultView) { this.defaultView = defaultView; }
    public Instant getCreatedAt() { return createdAt; }
}
