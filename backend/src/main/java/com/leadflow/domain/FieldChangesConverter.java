package com.leadflow.domain;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.List;

/** Persists a list of field changes as a JSON text column (null when there are none). */
@Converter
public class FieldChangesConverter implements AttributeConverter<List<FieldChange>, String> {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final TypeReference<List<FieldChange>> TYPE = new TypeReference<>() {
    };

    @Override
    public String convertToDatabaseColumn(List<FieldChange> changes) {
        if (changes == null || changes.isEmpty()) {
            return null;
        }
        try {
            return JSON.writeValueAsString(changes);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not serialise field changes", e);
        }
    }

    @Override
    public List<FieldChange> convertToEntityAttribute(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return JSON.readValue(json, TYPE);
        } catch (JsonProcessingException e) {
            return List.of(); // never break the timeline over one unreadable row
        }
    }
}
