package com.leadflow.web;

import com.leadflow.service.FollowUpService;
import com.leadflow.web.dto.FollowUpDtos.FollowUpDto;
import com.leadflow.web.dto.FollowUpDtos.FollowUpStatus;
import com.leadflow.web.dto.FollowUpDtos.UpdateFollowUpRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/follow-ups")
public class FollowUpController {

    private final FollowUpService followUpService;

    public FollowUpController(FollowUpService followUpService) {
        this.followUpService = followUpService;
    }

    /** Without a status, returns all open follow-ups ordered by due date. */
    @GetMapping
    public List<FollowUpDto> list(@RequestParam(required = false) FollowUpStatus status) {
        return followUpService.list(status);
    }

    @PatchMapping("/{id}")
    public FollowUpDto update(@PathVariable Long id, @Valid @RequestBody UpdateFollowUpRequest req) {
        return followUpService.update(id, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        followUpService.delete(id);
    }
}
