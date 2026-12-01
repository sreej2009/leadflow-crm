package com.leadflow.config;

import com.leadflow.domain.Lead;
import com.leadflow.domain.LeadStage;
import com.leadflow.repository.LeadRepository;
import com.leadflow.repository.ProjectRepository;
import com.leadflow.service.ProjectService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Keeps the rule "every Won lead has a project" true for data that existed before projects were
 * introduced (and for seeded Won leads). Additive and idempotent: only creates missing projects,
 * never modifies or deletes anything. Runs after the seeder.
 */
@Component
@Order(10)
public class ProjectBackfill implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(ProjectBackfill.class);

    private final LeadRepository leads;
    private final ProjectRepository projects;
    private final ProjectService projectService;

    public ProjectBackfill(LeadRepository leads, ProjectRepository projects, ProjectService projectService) {
        this.leads = leads;
        this.projects = projects;
        this.projectService = projectService;
    }

    @Override
    @Transactional
    public void run(String... args) {
        int created = 0;
        for (Lead lead : leads.findByStage(LeadStage.WON)) {
            if (!projects.existsByLeadId(lead.getId())) {
                projectService.createForWonLead(lead, null); // recorded in history as "System"
                created++;
            }
        }
        if (created > 0) {
            log.info("Created {} project(s) for existing Won leads", created);
        }
    }
}
