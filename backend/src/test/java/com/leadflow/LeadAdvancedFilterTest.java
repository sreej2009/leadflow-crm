package com.leadflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.Predicate;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Advanced lead filters and saved views, end to end through HTTP, security and the database.
 * Assertions check that EVERY returned lead satisfies the filter (not just counts), so they hold
 * even when other tests add leads to the shared in-memory database.
 */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:leadflow-test;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class LeadAdvancedFilterTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    String admin;
    String sarah;
    String marcus;
    long sarahId;
    long marcusId;

    @BeforeEach
    void login() throws Exception {
        admin = token("admin@leadflow.io", "admin123");
        sarah = token("sarah@leadflow.io", "sales123");
        marcus = token("marcus@leadflow.io", "sales123");
        sarahId = userId(sarah);
        marcusId = userId(marcus);
    }

    // ------------------------------------------------------------ text

    @Test
    void companyContainsAndDoesNotContain() throws Exception {
        List<JsonNode> hits = search(admin, "ALL", cond("COMPANY", "CONTAINS", "north"));
        assertFalse(hits.isEmpty());
        assertAll(hits, l -> text(l, "company").toLowerCase().contains("north"));
        assertTrue(names(hits).contains("Priya Raman"));

        List<JsonNode> without = search(admin, "ALL", cond("COMPANY", "NOT_CONTAINS", "a"));
        assertFalse(without.isEmpty());
        assertAll(without, l -> !text(l, "company").toLowerCase().contains("a"));
    }

    // ------------------------------------------------------------ enum

    @Test
    void stageIsAndIsNot() throws Exception {
        List<JsonNode> qualified = search(admin, "ALL", cond("STAGE", "IS", "QUALIFIED"));
        assertFalse(qualified.isEmpty());
        assertAll(qualified, l -> text(l, "stage").equals("QUALIFIED"));

        List<JsonNode> notNew = search(admin, "ALL", cond("STAGE", "IS_NOT", "NEW"));
        assertFalse(notNew.isEmpty());
        assertAll(notNew, l -> !text(l, "stage").equals("NEW"));
    }

    // ------------------------------------------------------------ number

    @Test
    void dealValueGreaterThanAndBetween() throws Exception {
        List<JsonNode> big = search(admin, "ALL", cond("EXPECTED_VALUE", "GT", "50000"));
        assertFalse(big.isEmpty());
        assertAll(big, l -> value(l).compareTo(new BigDecimal("50000")) > 0);

        List<JsonNode> mid = search(admin, "ALL", cond("EXPECTED_VALUE", "BETWEEN", "20000", "40000"));
        assertFalse(mid.isEmpty());
        assertAll(mid, l -> value(l).compareTo(new BigDecimal("20000")) >= 0 && value(l).compareTo(new BigDecimal("40000")) <= 0);
        assertTrue(names(mid).contains("Elena Petrova")); // 26,500
    }

    // ------------------------------------------------------------ date

    @Test
    void createdDateAfter() throws Exception {
        LocalDate cutoff = LocalDate.now().minusDays(10);
        List<JsonNode> recent = search(admin, "ALL", cond("CREATED_AT", "AFTER", cutoff.toString()));
        assertFalse(recent.isEmpty());
        Instant boundary = cutoff.plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant();
        assertAll(recent, l -> !Instant.parse(text(l, "createdAt")).isBefore(boundary));
        assertFalse(names(recent).contains("William Grant")); // created 40 days ago
    }

    // ------------------------------------------------------------ ALL / ANY

    @Test
    void multipleConditionsMatchAll() throws Exception {
        List<JsonNode> hits = search(admin, "ALL",
                cond("STAGE", "IS", "QUALIFIED"), cond("EXPECTED_VALUE", "GT", "50000"));
        assertAll(hits, l -> text(l, "stage").equals("QUALIFIED") && value(l).compareTo(new BigDecimal("50000")) > 0);
        assertTrue(names(hits).containsAll(List.of("Omar Haddad", "Leo Fischer")));
        assertFalse(names(hits).contains("Elena Petrova")); // qualified but only 26,500
    }

    @Test
    void multipleConditionsMatchAny() throws Exception {
        List<JsonNode> hits = search(admin, "ANY",
                cond("COMPANY", "CONTAINS", "Northwind"), cond("COMPANY", "CONTAINS", "Quantum"));
        assertEquals(List.of("Noah Patel", "Priya Raman"), names(hits).stream().sorted().toList());
    }

    // ------------------------------------------------------------ follow-up fields

    @Test
    void followUpStatusAndNextFollowUp() throws Exception {
        List<JsonNode> overdue = search(admin, "ALL", cond("FOLLOW_UP_STATUS", "IS", "OVERDUE"));
        assertTrue(names(overdue).containsAll(List.of("Daniel Okafor", "James Whitaker", "Noah Patel")));
        assertFalse(names(overdue).contains("Priya Raman")); // her follow-up is due today

        List<JsonNode> none = search(admin, "ALL", cond("NEXT_FOLLOW_UP", "IS_EMPTY"));
        assertTrue(names(none).contains("Hannah Lee"));
        assertFalse(names(none).contains("Grace Kim"));
    }

    // ------------------------------------------------------------ permissions

    @Test
    void repCannotFilterTheirWayIntoAnotherRepsLeads() throws Exception {
        // Directly asking for Marcus's leads returns nothing.
        assertTrue(search(sarah, "ALL", cond("OWNER", "IS", String.valueOf(marcusId))).isEmpty());

        // An ANY-match that would include Marcus's leads is still confined to Sarah's own.
        List<JsonNode> any = search(sarah, "ANY",
                cond("OWNER", "IS", String.valueOf(marcusId)), cond("COMPANY", "CONTAINS", "Quantum"),
                cond("STAGE", "IS", "NEW"));
        assertFalse(any.isEmpty());
        assertAll(any, l -> l.get("owner").get("id").asLong() == sarahId);
        assertFalse(names(any).contains("Noah Patel"));

        // Quick-filter ownerId is scoped the same way on the search endpoint.
        mvc.perform(post("/api/leads/search").header("Authorization", "Bearer " + sarah)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"ownerId\":" + marcusId + "}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));

        // Admin can filter by owner and sees exactly that rep's leads.
        List<JsonNode> marcusLeads = search(admin, "ALL", cond("OWNER", "IS", String.valueOf(marcusId)));
        assertFalse(marcusLeads.isEmpty());
        assertAll(marcusLeads, l -> l.get("owner").get("id").asLong() == marcusId);
    }

    @Test
    void ownerFieldIsOnlyOfferedToAdmins() throws Exception {
        mvc.perform(get("/api/leads/filter-fields").header("Authorization", "Bearer " + admin))
                .andExpect(jsonPath("$[*].field", hasItem("OWNER")))
                .andExpect(jsonPath("$[?(@.field=='COMPANY')].operators[*].value", everyItem(not(is("GT")))));
        mvc.perform(get("/api/leads/filter-fields").header("Authorization", "Bearer " + sarah))
                .andExpect(jsonPath("$[*].field", not(hasItem("OWNER"))));
    }

    // ------------------------------------------------------------ validation, paging, sorting

    @Test
    void rejectsInvalidConditionsWithClearMessages() throws Exception {
        searchRaw(admin, "ALL", cond("COMPANY", "GT", "5")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("can't be used with Company")));
        searchRaw(admin, "ALL", cond("STAGE", "IS", "MAYBE")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("not a valid stage")));
        searchRaw(admin, "ALL", cond("EXPECTED_VALUE", "BETWEEN", "100")).andExpect(status().isBadRequest());
        searchRaw(admin, "ALL", cond("EXPECTED_VALUE", "BETWEEN", "900", "100")).andExpect(status().isBadRequest());
        searchRaw(admin, "ALL", cond("CREATED_AT", "AFTER", "yesterday")).andExpect(status().isBadRequest());
        searchRaw(admin, "ALL", cond("NAME", "CONTAINS", " ")).andExpect(status().isBadRequest());
    }

    @Test
    void keepsServerSidePagingAndSorting() throws Exception {
        String body = "{\"match\":\"ALL\",\"conditions\":[" + cond("STAGE", "IS_NOT", "LOST")
                + "],\"page\":0,\"size\":3,\"sort\":\"expectedValue\",\"dir\":\"desc\"}";
        String res = mvc.perform(post("/api/leads/search").header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(3)))
                .andExpect(jsonPath("$.size").value(3))
                .andReturn().getResponse().getContentAsString();
        JsonNode page = json.readTree(res);
        assertTrue(page.get("totalElements").asLong() > 3);
        BigDecimal first = page.get("content").get(0).get("expectedValue").decimalValue();
        BigDecimal second = page.get("content").get(1).get("expectedValue").decimalValue();
        assertTrue(first.compareTo(second) >= 0);
    }

    // ------------------------------------------------------------ saved views

    @Test
    void savedViewLifecycle() throws Exception {
        String name = "Qualified big " + UUID.randomUUID().toString().substring(0, 6);
        String def = "{\"match\":\"ALL\",\"conditions\":[" + cond("STAGE", "IS", "QUALIFIED") + ","
                + cond("EXPECTED_VALUE", "GT", "50000") + "],\"source\":\"WEBSITE\"}";

        String created = mvc.perform(post("/api/saved-views").header("Authorization", "Bearer " + sarah)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\",\"isDefault\":true,\"definition\":" + def + "}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.isDefault").value(true))
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(created).get("id").asLong();

        // Reopen: the stored definition restores exactly.
        mvc.perform(get("/api/saved-views").header("Authorization", "Bearer " + sarah))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].definition.match", contains("ALL")))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].definition.source", contains("WEBSITE")))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].definition.conditions[1].operator", contains("GT")))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].definition.conditions[1].value", contains("50000")));

        // Duplicate names are rejected per user.
        mvc.perform(post("/api/saved-views").header("Authorization", "Bearer " + sarah)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name.toUpperCase() + "\",\"isDefault\":false,\"definition\":" + def + "}"))
                .andExpect(status().isConflict());

        // Invalid filters are rejected at save time.
        mvc.perform(post("/api/saved-views").header("Authorization", "Bearer " + sarah)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Broken\",\"isDefault\":false,\"definition\":{\"conditions\":[" + cond("COMPANY", "GT", "1") + "]}}"))
                .andExpect(status().isBadRequest());

        // Another user can neither see nor touch it.
        mvc.perform(get("/api/saved-views").header("Authorization", "Bearer " + marcus))
                .andExpect(jsonPath("$[*].id", not(hasItem((int) id))));
        mvc.perform(delete("/api/saved-views/" + id).header("Authorization", "Bearer " + marcus))
                .andExpect(status().isNotFound());

        // A second default view replaces the first; re-marking the same view keeps it default.
        String second = mvc.perform(post("/api/saved-views").header("Authorization", "Bearer " + sarah)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + " 2\",\"isDefault\":true,\"definition\":" + def + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long secondId = json.readTree(second).get("id").asLong();
        mvc.perform(get("/api/saved-views").header("Authorization", "Bearer " + sarah))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].isDefault", contains(false)))
                .andExpect(jsonPath("$[?(@.id==" + secondId + ")].isDefault", contains(true)));
        mvc.perform(patch("/api/saved-views/" + secondId).header("Authorization", "Bearer " + sarah)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"isDefault\":true}"))
                .andExpect(jsonPath("$.isDefault").value(true));

        // Rename, then delete.
        mvc.perform(patch("/api/saved-views/" + id).header("Authorization", "Bearer " + sarah)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Renamed " + id + "\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Renamed " + id));
        mvc.perform(delete("/api/saved-views/" + id).header("Authorization", "Bearer " + sarah))
                .andExpect(status().isNoContent());
        mvc.perform(delete("/api/saved-views/" + secondId).header("Authorization", "Bearer " + sarah))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/saved-views").header("Authorization", "Bearer " + sarah))
                .andExpect(jsonPath("$[*].id", not(hasItem((int) id))));
    }

    // ------------------------------------------------------------ helpers

    private static String cond(String field, String op, String... values) {
        StringBuilder sb = new StringBuilder("{\"field\":\"" + field + "\",\"operator\":\"" + op + "\"");
        if (values.length > 0) sb.append(",\"value\":\"").append(values[0]).append('"');
        if (values.length > 1) sb.append(",\"value2\":\"").append(values[1]).append('"');
        return sb.append('}').toString();
    }

    private ResultActions searchRaw(String token, String match, String... conditions) throws Exception {
        String body = "{\"match\":\"" + match + "\",\"size\":100,\"conditions\":[" + String.join(",", conditions) + "]}";
        return mvc.perform(post("/api/leads/search").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private List<JsonNode> search(String token, String match, String... conditions) throws Exception {
        String res = searchRaw(token, match, conditions).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        List<JsonNode> out = new ArrayList<>();
        json.readTree(res).get("content").forEach(out::add);
        return out;
    }

    private static void assertAll(List<JsonNode> leads, Predicate<JsonNode> condition) {
        for (JsonNode l : leads) {
            assertTrue(condition.test(l), "Lead did not match filter: " + l.get("name") + " " + l.get("company"));
        }
    }

    private static List<String> names(List<JsonNode> leads) {
        return leads.stream().map(l -> l.get("name").asText()).toList();
    }

    private static String text(JsonNode l, String field) {
        return l.get(field).asText();
    }

    private static BigDecimal value(JsonNode l) {
        return l.get("expectedValue").decimalValue();
    }

    private String token(String email, String password) throws Exception {
        String res = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("token").asText();
    }

    private long userId(String token) throws Exception {
        String res = mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + token))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("id").asLong();
    }
}
