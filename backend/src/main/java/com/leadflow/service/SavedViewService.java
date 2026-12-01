package com.leadflow.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.leadflow.domain.SavedView;
import com.leadflow.filter.LeadFilterSpecs;
import com.leadflow.filter.MatchMode;
import com.leadflow.repository.SavedViewRepository;
import com.leadflow.security.CurrentUser;
import com.leadflow.web.dto.SavedViewDtos.CreateViewRequest;
import com.leadflow.web.dto.SavedViewDtos.SavedViewDto;
import com.leadflow.web.dto.SavedViewDtos.UpdateViewRequest;
import com.leadflow.web.dto.SavedViewDtos.ViewDefinition;
import com.leadflow.web.error.ApiException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;

/**
 * Per-user saved lead filters. Every lookup is scoped to the signed-in user; another user's view
 * id simply returns 404. Saving a view only stores filters, and ownership scoping is still applied
 * when the view is used, so a view can never expose leads its user cannot already see.
 */
@Service
@Transactional
public class SavedViewService {

    private static final int MAX_VIEWS_PER_USER = 50;

    private final SavedViewRepository views;
    private final CurrentUser currentUser;
    private final ObjectMapper json;
    private final Clock clock;

    public SavedViewService(SavedViewRepository views, CurrentUser currentUser, ObjectMapper json, Clock clock) {
        this.views = views;
        this.currentUser = currentUser;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<SavedViewDto> list() {
        return views.findByUserIdOrderByNameAsc(currentUser.principal().id()).stream().map(this::toDto).toList();
    }

    public SavedViewDto create(CreateViewRequest req) {
        Long userId = currentUser.principal().id();
        String name = req.name().trim();
        if (views.existsByUserIdAndNameIgnoreCase(userId, name)) {
            throw ApiException.conflict("You already have a view called \"" + name + "\".");
        }
        if (views.countByUserId(userId) >= MAX_VIEWS_PER_USER) {
            throw ApiException.businessRule("You can save up to " + MAX_VIEWS_PER_USER + " views. Delete one first.");
        }
        validate(req.definition());
        if (req.isDefault()) {
            views.clearDefaultExcept(userId, -1L); // new view has no id yet
        }
        SavedView view = views.save(new SavedView(currentUser.entity(), name, write(req.definition()), req.isDefault()));
        return toDto(view);
    }

    public SavedViewDto update(Long id, UpdateViewRequest req) {
        SavedView view = load(id);
        Long userId = currentUser.principal().id();
        if (req.name() != null) {
            String name = req.name().trim();
            if (name.isEmpty()) {
                throw ApiException.badRequest("View name is required.");
            }
            if (views.existsByUserIdAndNameIgnoreCaseAndIdNot(userId, name, id)) {
                throw ApiException.conflict("You already have a view called \"" + name + "\".");
            }
            view.setName(name);
        }
        if (req.isDefault() != null) {
            if (req.isDefault()) {
                views.clearDefaultExcept(userId, id);
            }
            view.setDefaultView(req.isDefault());
        }
        return toDto(view);
    }

    public void delete(Long id) {
        views.delete(load(id));
    }

    private SavedView load(Long id) {
        return views.findByIdAndUserId(id, currentUser.principal().id())
                .orElseThrow(() -> ApiException.notFound("Saved view not found."));
    }

    /** Reject views that could not be applied later (same rules as a live search). */
    private void validate(ViewDefinition d) {
        LeadFilterSpecs.build(d.match() == null ? MatchMode.ALL : d.match(), d.conditions(),
                LocalDate.now(clock), clock.getZone());
    }

    private String write(ViewDefinition d) {
        try {
            return json.writeValueAsString(d);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not serialise view", e);
        }
    }

    private SavedViewDto toDto(SavedView v) {
        try {
            ViewDefinition d = json.readValue(v.getDefinitionJson(), ViewDefinition.class);
            return new SavedViewDto(v.getId(), v.getName(), v.isDefaultView(), d, v.getCreatedAt());
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored view " + v.getId() + " is unreadable", e);
        }
    }
}
