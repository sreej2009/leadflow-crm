package com.leadflow.web;

import com.leadflow.service.SavedViewService;
import com.leadflow.web.dto.SavedViewDtos.CreateViewRequest;
import com.leadflow.web.dto.SavedViewDtos.SavedViewDto;
import com.leadflow.web.dto.SavedViewDtos.UpdateViewRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** The signed-in user's saved lead views. */
@RestController
@RequestMapping("/api/saved-views")
public class SavedViewController {

    private final SavedViewService service;

    public SavedViewController(SavedViewService service) {
        this.service = service;
    }

    @GetMapping
    public List<SavedViewDto> list() {
        return service.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SavedViewDto create(@Valid @RequestBody CreateViewRequest req) {
        return service.create(req);
    }

    @PatchMapping("/{id}")
    public SavedViewDto update(@PathVariable Long id, @Valid @RequestBody UpdateViewRequest req) {
        return service.update(id, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        service.delete(id);
    }
}
