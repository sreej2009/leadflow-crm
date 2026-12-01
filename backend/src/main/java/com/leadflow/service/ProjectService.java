package com.leadflow.service;

import com.leadflow.domain.*;
import com.leadflow.repository.ActivityRepository;
import com.leadflow.repository.ProjectRepository;
import com.leadflow.security.CurrentUser;
import com.leadflow.web.error.ApiException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

/**
 * Won lead → delivery project with a starter checklist.
 *
 * Creation is called from inside LeadService's stage-change transaction, so the stage change and the
 * project commit or roll back together: a won lead is never left without its project (or vice versa).
 * Access follows lead ownership: reps see projects for leads they own, admins see all.
 */
@Service
@Transactional
public class ProjectService {

    static final List<String> STARTER_CHECKLIST = List.of("Kickoff call", "Collect requirements", "Send invoice");

    private final ProjectRepository projects;
    private final ActivityRepository activities;
    private final CurrentUser currentUser;

    public ProjectService(ProjectRepository projects, ActivityRepository activities, CurrentUser currentUser) {
        this.projects = projects;
        this.activities = activities;
        this.currentUser = currentUser;
    }

    /** Idempotent: returns the existing project if this lead already has one. */
    public Project createForWonLead(Lead lead, User actor) {
        if (lead.getStage() != LeadStage.WON) {
            throw new IllegalStateException("Projects are only created for Won leads");
        }
        Optional<Project> existing = projects.findByLeadId(lead.getId());
        if (existing.isPresent()) {
            return existing.get();
        }
        Project project = new Project(lead, lead.getCompany() + " — Onboarding", lead.getOwner());
        STARTER_CHECKLIST.forEach(project::addTask);
        projects.save(project);
        activities.save(new Activity(lead, actor, ActivityType.PROJECT_CREATED,
                "Created project \"" + project.getName() + "\" with starter checklist: " + String.join(", ", STARTER_CHECKLIST)));
        return project;
    }

    @Transactional(readOnly = true)
    public List<Project> list() {
        return projects.findVisible(currentUser.ownerScope());
    }

    /** The project for a lead the caller can already see (lead access is checked by the caller). */
    @Transactional(readOnly = true)
    public Optional<Project> forLead(Long leadId) {
        return projects.findByLeadId(leadId);
    }

    public Project setTaskDone(Long projectId, Long taskId, boolean done) {
        Project project = load(projectId);
        ProjectTask task = project.getTasks().stream().filter(t -> t.getId().equals(taskId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("Checklist item not found."));
        task.setDone(done);
        project.refreshStatus();
        return project;
    }

    /** Keeps the project with the lead when an admin reassigns it. */
    void moveToOwner(Long leadId, User newOwner) {
        projects.findByLeadId(leadId).ifPresent(p -> p.setOwner(newOwner));
    }

    void deleteForLead(Long leadId) {
        projects.findByLeadId(leadId).ifPresent(projects::delete);
    }

    @Transactional(readOnly = true)
    public Project load(Long projectId) {
        Project project = projects.findWithDetailsById(projectId)
                .orElseThrow(() -> ApiException.notFound("Project not found."));
        Long scope = currentUser.ownerScope();
        if (scope != null && !scope.equals(project.getLead().getOwner().getId())) {
            throw ApiException.notFound("Project not found."); // same 404 as for leads: no existence leak
        }
        return project;
    }
}
