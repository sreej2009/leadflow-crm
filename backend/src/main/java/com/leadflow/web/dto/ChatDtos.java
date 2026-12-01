package com.leadflow.web.dto;

import com.leadflow.domain.ChatCard;
import com.leadflow.domain.ChatMessage;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

/** Internal team chat (LeadFlow user ↔ LeadFlow user). */
public final class ChatDtos {

    private ChatDtos() {
    }

    /** No senderId field: the sender is always the signed-in user. */
    public record SendMessageRequest(
            @NotBlank(message = "Message can't be empty")
            @Size(max = 2000, message = "Messages can be at most 2000 characters") String body) {
    }

    /** Share exactly one of leadId / projectId with a teammate, with an optional note. */
    public record ShareRequest(
            @NotNull(message = "Choose a teammate") Long recipientId,
            Long leadId,
            Long projectId,
            @Size(max = 500, message = "Notes can be at most 500 characters") String note) {
    }

    public record MessageDto(Long id, Long senderId, Long recipientId, boolean mine, String kind, String body,
                             ChatCard card, Instant createdAt, Instant readAt) {

        public static MessageDto from(ChatMessage m, Long me) {
            return new MessageDto(m.getId(), m.getSender().getId(), m.getRecipient().getId(),
                    m.getSender().getId().equals(me), m.getKind().name(), m.getBody(), m.getCard(),
                    m.getCreatedAt(), m.getReadAt());
        }
    }

    public record ConversationDto(UserDto user, MessageDto lastMessage, long unread, boolean active) {
    }

    public record ShareTargetDto(UserDto user, boolean canView) {
    }

    public record UnreadDto(long count) {
    }
}
