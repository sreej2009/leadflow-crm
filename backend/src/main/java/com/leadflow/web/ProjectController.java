package com.leadflow.web;

import com.leadflow.service.ProjectService;
import com.leadflow.web.dto.ProjectDtos.ProjectDto;
import com.leadflow.web.dto.ProjectDtos.UpdateTaskRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Projects created from Won leads. Visible to the lead owner and admins. */
@RestController
@RequestMapping("/api/projects")
public class ProjectController {

    private final ProjectService projectService;

    public ProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    @GetMapping
    public List<ProjectDto> list() {
        return projectService.list().stream().map(ProjectDto::from).toList();
    }

    @GetMapping("/{id}")
    public ProjectDto get(@PathVariable Long id) {
        return ProjectDto.from(projectService.load(id));
    }

    @PatchMapping("/{id}/tasks/{taskId}")
    public ProjectDto setTask(@PathVariable Long id, @PathVariable Long taskId, @Valid @RequestBody UpdateTaskRequest req) {
        return ProjectDto.from(projectService.setTaskDone(id, taskId, req.done()));
    }
}
