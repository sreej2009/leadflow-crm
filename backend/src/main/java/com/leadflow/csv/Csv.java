package com.leadflow.csv;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Minimal RFC 4180 CSV support (no dependency): quoted fields, escaped quotes (""),
 * commas and line breaks inside quotes, CRLF/LF line endings and a UTF-8 BOM.
 */
public final class Csv {

    private Csv() {
    }

    /** Parses text into records. Each record keeps its 1-based starting line number for error messages. */
    public static List<Record> parse(String text) {
        List<Record> records = new ArrayList<>();
        if (text == null) return records;
        if (text.startsWith("﻿")) text = text.substring(1);

        List<String> fields = new ArrayList<>();
        StringBuilder field = new StringBuilder();
        boolean inQuotes = false;
        int line = 1;
        int recordLine = 1;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (inQuotes) {
                if (c == '"') {
                    if (i + 1 < text.length() && text.charAt(i + 1) == '"') {
                        field.append('"');
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    if (c == '\n') line++;
                    field.append(c);
                }
            } else if (c == '"' && field.isEmpty()) {
                inQuotes = true;
            } else if (c == ',') {
                fields.add(field.toString());
                field.setLength(0);
            } else if (c == '\n' || c == '\r') {
                if (c == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') i++;
                fields.add(field.toString());
                field.setLength(0);
                addIfNotBlank(records, fields, recordLine);
                fields = new ArrayList<>();
                line++;
                recordLine = line;
            } else {
                field.append(c);
            }
        }
        if (inQuotes) {
            throw new IllegalArgumentException("Unclosed quoted field starting on line " + recordLine + ".");
        }
        if (!field.isEmpty() || !fields.isEmpty()) {
            fields.add(field.toString());
            addIfNotBlank(records, fields, recordLine);
        }
        return records;
    }

    private static void addIfNotBlank(List<Record> records, List<String> fields, int line) {
        boolean blank = fields.stream().allMatch(f -> f.isBlank());
        if (!blank) records.add(new Record(line, List.copyOf(fields)));
    }

    public record Record(int line, List<String> fields) {
        public String get(int index) {
            return index >= 0 && index < fields.size() ? fields.get(index).trim() : "";
        }
    }

    // ---------------------------------------------------------------- writing

    private static final Pattern PHONE_LIKE = Pattern.compile("^\\+?[0-9()\\-.\\s]+$");

    /**
     * Escapes one value. Values starting with = + - @ (or tab/CR) are prefixed with an apostrophe so
     * spreadsheets don't evaluate them as formulas (CSV injection); phone numbers like "+91 …" are exempt.
     */
    public static String cell(String value) {
        if (value == null) return "";
        String v = value;
        if (!v.isEmpty() && "=+-@\t\r".indexOf(v.charAt(0)) >= 0 && !PHONE_LIKE.matcher(v).matches()) {
            v = "'" + v;
        }
        boolean quote = v.contains(",") || v.contains("\"") || v.contains("\n") || v.contains("\r") || v.startsWith(" ") || v.endsWith(" ");
        return quote ? "\"" + v.replace("\"", "\"\"") + "\"" : v;
    }

    public static String row(List<String> values) {
        return String.join(",", values.stream().map(Csv::cell).toList()) + "\r\n";
    }
}
