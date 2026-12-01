package com.leadflow.web.dto;

import com.leadflow.domain.Project;
import com.leadflow.domain.ProjectTask;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class ProjectDtos {

    private ProjectDtos() {
    }

    public record TaskDto(Long id, String title, int position, boolean done, Instant completedAt) {
        static TaskDto from(ProjectTask t) {
            return new TaskDto(t.getId(), t.getTitle(), t.getPosition(), t.isDone(), t.getCompletedAt());
        }
    }

    public record ProjectDto(Long id, String name, String company, String status, UserDto owner,
                             Long leadId, String leadName, BigDecimal dealValue, Instant createdAt,
                             int doneCount, List<TaskDto> tasks) {

        public static ProjectDto from(Project p) {
            List<TaskDto> tasks = p.getTasks().stream().map(TaskDto::from).toList();
            return new ProjectDto(p.getId(), p.getName(), p.getCompany(), p.getStatus().name(), UserDto.from(p.getOwner()),
                    p.getLead().getId(), p.getLead().getName(), p.getLead().getExpectedValue(), p.getCreatedAt(),
                    (int) tasks.stream().filter(TaskDto::done).count(), tasks);
        }
    }

    public record UpdateTaskRequest(@NotNull(message = "Done flag is required") Boolean done) {
    }
}
