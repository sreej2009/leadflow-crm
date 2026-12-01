package com.leadflow.web;

import com.leadflow.service.DashboardService;
import com.leadflow.web.dto.DashboardDtos.DashboardDto;
import com.leadflow.web.dto.DashboardDtos.PipelineColumn;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
public class DashboardController {

    private final DashboardService dashboardService;

    public DashboardController(DashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @GetMapping("/dashboard")
    public DashboardDto dashboard() {
        return dashboardService.dashboard();
    }

    @GetMapping("/pipeline")
    public List<PipelineColumn> pipeline(@RequestParam(required = false) Long ownerId) {
        return dashboardService.pipeline(ownerId);
    }
}
