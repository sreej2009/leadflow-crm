package com.leadflow.service;

import com.leadflow.repository.ActivityRepository;
import com.leadflow.web.dto.ActivityDto;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class ActivityService {

    private final ActivityRepository activities;
    private final LeadService leadService;

    public ActivityService(ActivityRepository activities, LeadService leadService) {
        this.activities = activities;
        this.leadService = leadService;
    }

    @Transactional(readOnly = true)
    public List<ActivityDto> forLead(Long leadId) {
        leadService.get(leadId); // access check: 404 if not visible to the caller
        return activities.findByLeadIdOrderByCreatedAtDescIdDesc(leadId).stream().map(ActivityDto::from).toList();
    }
}
