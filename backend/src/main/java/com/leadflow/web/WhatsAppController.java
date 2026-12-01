package com.leadflow.web;

import com.leadflow.service.WhatsAppService;
import com.leadflow.web.dto.WhatsAppDtos.ConversationDto;
import com.leadflow.web.dto.WhatsAppDtos.MessageDto;
import com.leadflow.web.dto.WhatsAppDtos.SendRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** WhatsApp with one lead. Access is checked per lead by the service (404 for leads you can't see). */
@RestController
@RequestMapping("/api/leads/{leadId}/whatsapp")
public class WhatsAppController {

    private final WhatsAppService whatsApp;

    public WhatsAppController(WhatsAppService whatsApp) {
        this.whatsApp = whatsApp;
    }

    @GetMapping
    public ConversationDto conversation(@PathVariable Long leadId) {
        return whatsApp.conversation(leadId);
    }

    @PostMapping("/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public MessageDto send(@PathVariable Long leadId, @Valid @RequestBody SendRequest req) {
        return whatsApp.send(leadId, req.body());
    }

    /** Demo mode only: record a clearly labelled, simulated reply from the lead. */
    @PostMapping("/simulate-reply")
    @ResponseStatus(HttpStatus.CREATED)
    public MessageDto simulateReply(@PathVariable Long leadId, @Valid @RequestBody SendRequest req) {
        return whatsApp.simulateReply(leadId, req.body());
    }
}
