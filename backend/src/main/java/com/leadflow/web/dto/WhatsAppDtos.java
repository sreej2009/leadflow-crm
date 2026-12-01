package com.leadflow.web.dto;

import com.leadflow.domain.WhatsAppMessage;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

/** WhatsApp with external leads (LeadFlow user ↔ lead). */
public final class WhatsAppDtos {

    private WhatsAppDtos() {
    }

    /** The lead and recipient number come from the URL + database, never from the client. */
    public record SendRequest(
            @NotBlank(message = "Message can't be empty")
            @Size(max = 4096, message = "WhatsApp messages can be at most 4096 characters") String body) {
    }

    public record MessageDto(Long id, String direction, String body, String status, String provider, String error,
                             UserDto sentBy, Instant createdAt) {

        public static MessageDto from(WhatsAppMessage m) {
            return new MessageDto(m.getId(), m.getDirection().name(), m.getBody(), m.getStatus().name(),
                    m.getProvider(), m.getError(), UserDto.from(m.getSentBy()), m.getCreatedAt());
        }
    }

    /**
     * @param mode           "DEMO" (nothing is delivered) or "LIVE" (WhatsApp Business Cloud API)
     * @param clickToChatUrl wa.me fallback that opens WhatsApp on the user's device (null without a valid number)
     */
    public record ConversationDto(Long leadId, String leadName, String company, String ownerName,
                                  java.math.BigDecimal expectedValue, String phone, boolean phoneValid,
                                  String mode, String provider, String clickToChatUrl, List<MessageDto> messages) {
    }
}
