package com.leadflow.web;

import com.leadflow.domain.LeadSource;
import com.leadflow.domain.LeadStage;
import com.leadflow.filter.LeadFilterCatalog;
import com.leadflow.web.dto.LeadSearchDtos.FilterFieldDto;
import com.leadflow.web.dto.LeadSearchDtos.LeadSearchRequest;
import com.leadflow.service.ActivityService;
import com.leadflow.service.FollowUpService;
import com.leadflow.service.LeadService;
import com.leadflow.web.dto.ActivityDto;
import com.leadflow.web.dto.FollowUpDtos.CreateFollowUpRequest;
import com.leadflow.web.dto.FollowUpDtos.FollowUpDto;
import com.leadflow.web.dto.LeadDtos.*;
import com.leadflow.web.dto.PageResponse;
import com.leadflow.web.error.ApiException;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/leads")
public class LeadController {

    private static final Set<String> SORTABLE = Set.of("name", "company", "expectedValue", "stage", "createdAt", "updatedAt");
    private static final int MAX_PAGE_SIZE = 100;

    private final LeadService leadService;
    private final FollowUpService followUpService;
    private final ActivityService activityService;
    private final LeadFilterCatalog filterCatalog;

    public LeadController(LeadService leadService, FollowUpService followUpService, ActivityService activityService,
                          LeadFilterCatalog filterCatalog) {
        this.leadService = leadService;
        this.followUpService = followUpService;
        this.activityService = activityService;
        this.filterCatalog = filterCatalog;
    }

    @GetMapping
    public PageResponse<LeadDto> list(@RequestParam(required = false) String q,
                                      @RequestParam(required = false) LeadStage stage,
                                      @RequestParam(required = false) Long ownerId,
                                      @RequestParam(required = false) LeadSource source,
                                      @RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "20") int size,
                                      @RequestParam(defaultValue = "createdAt") String sort,
                                      @RequestParam(defaultValue = "desc") String dir) {
        return PageResponse.from(leadService.search(q, stage, ownerId, source, pageable(page, size, sort, dir)), LeadDto::from);
    }

    /**
     * Same as GET /api/leads plus advanced filter conditions. POST because the condition list is
     * structured data that doesn't fit cleanly in query parameters. Read-only; nothing is modified.
     */
    @PostMapping("/search")
    public PageResponse<LeadDto> search(@Valid @RequestBody LeadSearchRequest req) {
        var pageable = pageable(req.page() == null ? 0 : req.page(), req.size() == null ? 20 : req.size(),
                req.sort() == null ? "createdAt" : req.sort(), req.dir() == null ? "desc" : req.dir());
        return PageResponse.from(leadService.search(req.q(), req.stage(), req.ownerId(), req.source(),
                req.match(), req.conditions(), pageable), LeadDto::from);
    }

    @GetMapping("/filter-fields")
    public List<FilterFieldDto> filterFields() {
        return filterCatalog.fields();
    }

    private static PageRequest pageable(int page, int size, String sort, String dir) {
        if (!SORTABLE.contains(sort)) {
            throw ApiException.badRequest("Cannot sort by '" + sort + "'.");
        }
        Sort.Direction direction = "asc".equalsIgnoreCase(dir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        return PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(direction, sort).and(Sort.by(Sort.Direction.DESC, "id")));
    }

    @GetMapping("/{id}")
    public LeadDto get(@PathVariable Long id) {
        return LeadDto.from(leadService.get(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public LeadDto create(@Valid @RequestBody CreateLeadRequest req) {
        return LeadDto.from(leadService.create(req));
    }

    @PutMapping("/{id}")
    public LeadDto update(@PathVariable Long id, @Valid @RequestBody UpdateLeadRequest req) {
        return LeadDto.from(leadService.update(id, req));
    }

    @PatchMapping("/{id}/stage")
    public LeadDto changeStage(@PathVariable Long id, @Valid @RequestBody StageChangeRequest req) {
        return LeadDto.from(leadService.changeStage(id, req));
    }

    @PatchMapping("/{id}/owner")
    @PreAuthorize("hasRole('ADMIN')")
    public LeadDto reassign(@PathVariable Long id, @Valid @RequestBody ReassignRequest req) {
        return LeadDto.from(leadService.reassign(id, req));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        leadService.delete(id);
    }

    @GetMapping("/{id}/activities")
    public List<ActivityDto> activities(@PathVariable Long id) {
        return activityService.forLead(id);
    }

    @GetMapping("/{id}/follow-ups")
    public List<FollowUpDto> followUps(@PathVariable Long id) {
        return followUpService.forLead(id);
    }

    @PostMapping("/{id}/follow-ups")
    @ResponseStatus(HttpStatus.CREATED)
    public FollowUpDto createFollowUp(@PathVariable Long id, @Valid @RequestBody CreateFollowUpRequest req) {
        return followUpService.create(id, req);
    }
}
