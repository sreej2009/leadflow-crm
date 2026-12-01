package com.leadflow.web;

import com.leadflow.domain.LeadSource;
import com.leadflow.domain.LeadStage;
import com.leadflow.filter.LeadFilterCatalog;
import com.leadflow.web.dto.LeadSearchDtos.FilterFieldDto;
import com.leadflow.web.dto.LeadSearchDtos.LeadSearchRequest;
import com.leadflow.service.ActivityService;
import com.leadflow.service.FollowUpService;
import com.leadflow.ai.AiRequest.AiTask;
import com.leadflow.service.AiAssistantService;
import com.leadflow.service.LeadExportService;
import com.leadflow.service.LeadImportService;
import com.leadflow.service.LeadService;
import com.leadflow.service.ProjectService;
import com.leadflow.web.dto.AiDtos.AiDraftRequest;
import com.leadflow.web.dto.AiDtos.AiResponse;
import com.leadflow.web.dto.ImportDtos.ImportResult;
import com.leadflow.web.dto.ProjectDtos.ProjectDto;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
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
    private final LeadImportService importService;
    private final LeadExportService exportService;
    private final AiAssistantService aiService;
    private final ProjectService projectService;

    public LeadController(LeadService leadService, FollowUpService followUpService, ActivityService activityService,
                          LeadFilterCatalog filterCatalog, LeadImportService importService, LeadExportService exportService,
                          AiAssistantService aiService, ProjectService projectService) {
        this.leadService = leadService;
        this.followUpService = followUpService;
        this.activityService = activityService;
        this.filterCatalog = filterCatalog;
        this.importService = importService;
        this.exportService = exportService;
        this.aiService = aiService;
        this.projectService = projectService;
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

    /**
     * CSV export of every lead matching the same filters as /search (paging fields are ignored).
     * Scoping happens in LeadService.search, so a rep can only ever export their own leads.
     */
    @PostMapping("/export")
    public ResponseEntity<byte[]> export(@Valid @RequestBody LeadSearchRequest req) {
        Sort sort = pageable(0, 1, req.sort() == null ? "createdAt" : req.sort(), req.dir() == null ? "desc" : req.dir()).getSort();
        LeadExportService.Export export = exportService.export(req, sort);
        return ResponseEntity.ok()
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(export.filename()).build().toString())
                .header("X-Export-Count", String.valueOf(export.rows()))
                .header(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, "X-Export-Count, Content-Disposition")
                .body(export.csv());
    }

    /** CSV import: valid rows are created, invalid rows are reported by line number. */
    @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ImportResult importCsv(@RequestParam("file") MultipartFile file) throws IOException {
        if (file.isEmpty()) {
            throw ApiException.badRequest("Choose a CSV file to import.");
        }
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().toLowerCase(Locale.ROOT);
        if (!name.endsWith(".csv")) {
            throw ApiException.badRequest("Only .csv files can be imported.");
        }
        return importService.importCsv(new String(file.getBytes(), StandardCharsets.UTF_8));
    }

    /** AI assistant: next-step, follow-up-email or whatsapp-message for a lead the caller can see. */
    @PostMapping("/{id}/ai/{task}")
    public AiResponse ai(@PathVariable Long id, @PathVariable String task,
                         @RequestBody(required = false) AiDraftRequest body) {
        AiTask aiTask = switch (task) {
            case "next-step" -> AiTask.NEXT_STEP;
            case "follow-up-email" -> AiTask.FOLLOW_UP_EMAIL;
            case "whatsapp-message" -> AiTask.WHATSAPP_MESSAGE;
            case "whatsapp-shorter" -> AiTask.WHATSAPP_SHORTER;
            case "whatsapp-professional" -> AiTask.WHATSAPP_PROFESSIONAL;
            case "whatsapp-proposal" -> AiTask.WHATSAPP_PROPOSAL;
            case "whatsapp-overdue" -> AiTask.WHATSAPP_OVERDUE;
            default -> throw ApiException.notFound("Unknown assistant action.");
        };
        String draft = body == null ? null : body.draft();
        if (draft != null && draft.length() > 4096) throw ApiException.badRequest("Draft is too long.");
        return aiService.generate(id, aiTask, draft);
    }

    /** The delivery project created when this lead was won (404 if none). */
    @GetMapping("/{id}/project")
    public ProjectDto project(@PathVariable Long id) {
        leadService.get(id); // authorization
        return projectService.forLead(id).map(ProjectDto::from)
                .orElseThrow(() -> ApiException.notFound("This lead has no project yet."));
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
