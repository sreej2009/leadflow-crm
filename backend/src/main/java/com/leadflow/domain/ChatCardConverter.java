package com.leadflow.domain;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/** Persists a shared lead/project card as a JSON text column (null for plain text messages). */
@Converter
public class ChatCardConverter implements AttributeConverter<ChatCard, String> {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Override
    public String convertToDatabaseColumn(ChatCard card) {
        if (card == null) return null;
        try {
            return JSON.writeValueAsString(card);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not serialise chat card", e);
        }
    }

    @Override
    public ChatCard convertToEntityAttribute(String json) {
        if (json == null || json.isBlank()) return null;
        try {
            return JSON.readValue(json, ChatCard.class);
        } catch (JsonProcessingException e) {
            return null; // show the message text rather than failing the whole conversation
        }
    }
}
