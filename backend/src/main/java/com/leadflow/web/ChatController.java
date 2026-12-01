package com.leadflow.web;

import com.leadflow.service.ChatService;
import com.leadflow.web.dto.ChatDtos.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Internal team chat. Every route is relative to the signed-in user (the conversation partner is in
 * the URL, the sender always comes from the token), so nobody can read or post into someone else's
 * conversation.
 */
@RestController
@RequestMapping("/api/chat")
public class ChatController {

    private final ChatService chat;

    public ChatController(ChatService chat) {
        this.chat = chat;
    }

    @GetMapping("/conversations")
    public List<ConversationDto> conversations() {
        return chat.conversations();
    }

    @GetMapping("/conversations/{userId}/messages")
    public List<MessageDto> thread(@PathVariable Long userId) {
        return chat.thread(userId);
    }

    @PostMapping("/conversations/{userId}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public MessageDto send(@PathVariable Long userId, @Valid @RequestBody SendMessageRequest req) {
        return chat.send(userId, req.body());
    }

    @PostMapping("/conversations/{userId}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markRead(@PathVariable Long userId) {
        chat.markRead(userId);
    }

    @GetMapping("/unread")
    public UnreadDto unread() {
        return new UnreadDto(chat.unreadCount());
    }

    @GetMapping("/share-targets")
    public List<ShareTargetDto> shareTargets(@RequestParam(required = false) Long leadId,
                                             @RequestParam(required = false) Long projectId) {
        return chat.shareTargets(leadId, projectId);
    }

    @PostMapping("/share")
    @ResponseStatus(HttpStatus.CREATED)
    public MessageDto share(@Valid @RequestBody ShareRequest req) {
        return chat.share(req);
    }
}
