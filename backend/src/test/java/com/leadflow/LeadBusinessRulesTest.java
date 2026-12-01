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

import java.time.LocalDate;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end checks of the business rules through the real HTTP API, security filter and database.
 * Runs against an in-memory H2 seeded with the demo users.
 */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:leadflow-test;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class LeadBusinessRulesTest {

    @Autowired
    MockMvc mvc;
    @Autowired
    ObjectMapper json;

    String admin;
    String sarah;
    String marcus;

    @BeforeEach
    void login() throws Exception {
        admin = token("admin@leadflow.io", "admin123");
        sarah = token("sarah@leadflow.io", "sales123");
        marcus = token("marcus@leadflow.io", "sales123");
    }

    // ------------------------------------------------------------ authentication

    @Test
    void rejectsBadCredentialsAndAnonymousRequests() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"sarah@leadflow.io\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid email or password."));

        mvc.perform(get("/api/leads")).andExpect(status().isUnauthorized());
    }

    // ------------------------------------------------------------ authorization

    @Test
    void repCannotReachAnotherRepsLeadByChangingTheId() throws Exception {
        long marcusLead = createLead(marcus, "{}");

        mvc.perform(get("/api/leads/" + marcusLead).header("Authorization", bearer(sarah)))
                .andExpect(status().isNotFound());
        mvc.perform(put("/api/leads/" + marcusLead).header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON).content(leadJson(uniqueEmail(), "{}")))
                .andExpect(status().isNotFound());
        mvc.perform(patch("/api/leads/" + marcusLead + "/stage").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"stage\":\"CONTACTED\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/leads/" + marcusLead).header("Authorization", bearer(sarah)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/leads/" + marcusLead + "/activities").header("Authorization", bearer(sarah)))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/leads/" + marcusLead + "/follow-ups").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"x\",\"dueDate\":\"" + LocalDate.now() + "\"}"))
                .andExpect(status().isNotFound());

        // Owner and admin can still see it.
        mvc.perform(get("/api/leads/" + marcusLead).header("Authorization", bearer(marcus))).andExpect(status().isOk());
        mvc.perform(get("/api/leads/" + marcusLead).header("Authorization", bearer(admin))).andExpect(status().isOk());
    }

    @Test
    void repListIsAlwaysScopedToTheirOwnLeads() throws Exception {
        long marcusId = userId(marcus);
        long sarahId = userId(sarah);

        mvc.perform(get("/api/leads?size=100").header("Authorization", bearer(sarah)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].owner.id", everyItem(is((int) sarahId))));

        // Asking for another rep's leads yields nothing rather than leaking them.
        mvc.perform(get("/api/leads?ownerId=" + marcusId).header("Authorization", bearer(sarah)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        mvc.perform(get("/api/leads?ownerId=" + marcusId).header("Authorization", bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements", greaterThan(0)));
    }

    @Test
    void repCannotCreateLeadsForSomeoneElse() throws Exception {
        mvc.perform(post("/api/leads").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(leadJson(uniqueEmail(), "{\"ownerId\":" + userId(marcus) + "}")))
                .andExpect(status().isForbidden());
    }

    @Test
    void onlyAdminCanReassignAndOpenFollowUpsMoveWithTheLead() throws Exception {
        long lead = createLead(sarah, "{}");
        mvc.perform(post("/api/leads/" + lead + "/follow-ups").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Call back\",\"dueDate\":\"" + LocalDate.now().plusDays(1) + "\"}"))
                .andExpect(status().isCreated());

        String body = "{\"ownerId\":" + userId(marcus) + "}";
        mvc.perform(patch("/api/leads/" + lead + "/owner").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());

        mvc.perform(patch("/api/leads/" + lead + "/owner").header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.owner.name").value("Marcus Reed"));

        mvc.perform(get("/api/leads/" + lead + "/follow-ups").header("Authorization", bearer(marcus)))
                .andExpect(jsonPath("$[0].assignee.name").value("Marcus Reed"));
        mvc.perform(get("/api/leads/" + lead).header("Authorization", bearer(sarah)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/leads/" + lead + "/activities").header("Authorization", bearer(admin)))
                .andExpect(jsonPath("$[0].type").value("OWNER_CHANGED"));
    }

    // ------------------------------------------------------------ validation & duplicates

    @Test
    void validatesInputAndReturnsFieldErrors() throws Exception {
        mvc.perform(post("/api/leads").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"company\":\"Acme\",\"email\":\"not-an-email\",\"source\":\"WEBSITE\",\"expectedValue\":-5}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.name").exists())
                .andExpect(jsonPath("$.fieldErrors.email").exists())
                .andExpect(jsonPath("$.fieldErrors.expectedValue").exists());
    }

    @Test
    void preventsDuplicateLeadsByEmailIgnoringCase() throws Exception {
        String email = uniqueEmail();
        createLeadWithEmail(sarah, email);

        // Even a different rep cannot create the same lead again.
        mvc.perform(post("/api/leads").header("Authorization", bearer(marcus))
                        .contentType(MediaType.APPLICATION_JSON).content(leadJson(email.toUpperCase(), "{}")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", containsString("already exists")));
    }

    // ------------------------------------------------------------ stage workflow

    @Test
    void newLeadsStartInNewAndCannotSkipStages() throws Exception {
        long lead = createLead(sarah, "{}");
        mvc.perform(get("/api/leads/" + lead).header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$.stage").value("NEW"))
                .andExpect(jsonPath("$.allowedNextStages", containsInAnyOrder("CONTACTED", "LOST")));

        stage(sarah, lead, "QUALIFIED", null).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.message", containsString("Cannot move a lead from New to Qualified")));
        stage(sarah, lead, "WON", null).andExpect(status().isUnprocessableEntity());
        stage(sarah, lead, "CONTACTED", null).andExpect(status().isOk());

        mvc.perform(get("/api/leads/" + lead + "/activities").header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$[0].type").value("STAGE_CHANGED"))
                .andExpect(jsonPath("$[0].message").value("Moved from New to Contacted"));
    }

    @Test
    void wonRequiresPositiveDealValue() throws Exception {
        long lead = createLead(sarah, "{\"expectedValue\":0}");
        stage(sarah, lead, "CONTACTED", null).andExpect(status().isOk());
        stage(sarah, lead, "QUALIFIED", null).andExpect(status().isOk());
        stage(sarah, lead, "PROPOSAL_SENT", null).andExpect(status().isOk());

        stage(sarah, lead, "WON", null).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.message", containsString("greater than 0")));

        mvc.perform(put("/api/leads/" + lead).header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(leadJson(emailOf(sarah, lead), "{\"expectedValue\":12000}")))
                .andExpect(status().isOk());
        stage(sarah, lead, "WON", null).andExpect(status().isOk()).andExpect(jsonPath("$.closedAt").exists());

        // A won deal cannot have its value dropped back to zero.
        mvc.perform(put("/api/leads/" + lead).header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(leadJson(emailOf(sarah, lead), "{\"expectedValue\":0}")))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void lostRequiresReasonAndTerminalStagesAreFinal() throws Exception {
        long lead = createLead(sarah, "{}");
        stage(sarah, lead, "LOST", null).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.message").value("A reason is required when marking a lead as Lost."));
        stage(sarah, lead, "LOST", "   ").andExpect(status().isUnprocessableEntity());

        stage(sarah, lead, "LOST", "No budget").andExpect(status().isOk())
                .andExpect(jsonPath("$.lostReason").value("No budget"))
                .andExpect(jsonPath("$.allowedNextStages", empty()));

        stage(sarah, lead, "CONTACTED", null).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.message", containsString("final")));
        stage(admin, lead, "NEW", null).andExpect(status().isUnprocessableEntity());
    }

    // ------------------------------------------------------------ history

    @Test
    void editHistoryRecordsBeforeAndAfterValuesPerField() throws Exception {
        long lead = createLead(sarah, "{\"name\":\"Amelia Scott\",\"phone\":\"\",\"expectedValue\":18000}");
        String email = emailOf(sarah, lead);

        mvc.perform(put("/api/leads/" + lead).header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(leadJson(email, "{\"name\":\"Amelia S\",\"phone\":\"+91 98765 43210\",\"expectedValue\":250000}")))
                .andExpect(status().isOk());

        mvc.perform(get("/api/leads/" + lead + "/activities").header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$[0].type").value("LEAD_UPDATED"))
                .andExpect(jsonPath("$[0].changes", hasSize(3)))
                .andExpect(jsonPath("$[0].changes[0].label").value("Name"))
                .andExpect(jsonPath("$[0].changes[0].from").value("Amelia Scott"))
                .andExpect(jsonPath("$[0].changes[0].to").value("Amelia S"))
                .andExpect(jsonPath("$[0].changes[1].label").value("Phone"))
                .andExpect(jsonPath("$[0].changes[1].from").doesNotExist())
                .andExpect(jsonPath("$[0].changes[1].to").value("+91 98765 43210"))
                .andExpect(jsonPath("$[0].changes[2].label").value("Deal value"))
                .andExpect(jsonPath("$[0].changes[2].from").value("₹18,000"))
                .andExpect(jsonPath("$[0].changes[2].to").value("₹2,50,000"))
                // Unchanged fields are not listed, and other events carry no changes.
                .andExpect(jsonPath("$[0].changes[*].field", not(hasItem("company"))))
                .andExpect(jsonPath("$[1].type").value("LEAD_CREATED"))
                .andExpect(jsonPath("$[1].changes", empty()));
    }

    // ------------------------------------------------------------ follow-up edits

    @Test
    void followUpCanBeEditedRescheduledAndReassignedWithinTheRules() throws Exception {
        long lead = createLead(sarah, "{}");
        String created = mvc.perform(post("/api/leads/" + lead + "/follow-ups").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Call: intro\",\"dueDate\":\"" + LocalDate.now().plusDays(1) + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long fu = json.readTree(created).get("id").asLong();
        String due = LocalDate.now().plusDays(5).toString();

        // Reschedule + rename in one call; history records exact before/after values.
        mvc.perform(patch("/api/follow-ups/" + fu).header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Call: pricing\",\"dueDate\":\"" + due + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Call: pricing"))
                .andExpect(jsonPath("$.dueDate").value(due))
                .andExpect(jsonPath("$.status").value("UPCOMING"));
        mvc.perform(get("/api/leads/" + lead + "/activities").header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$[0].type").value("FOLLOW_UP_UPDATED"))
                .andExpect(jsonPath("$[0].changes[*].label", contains("Title", "Due date")))
                .andExpect(jsonPath("$[0].changes[0].from").value("Call: intro"));

        // Same rules as creation: no past dates, assignee must be the lead owner or an admin.
        mvc.perform(patch("/api/follow-ups/" + fu).header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dueDate\":\"" + LocalDate.now().minusDays(1) + "\"}"))
                .andExpect(status().isUnprocessableEntity());
        mvc.perform(patch("/api/follow-ups/" + fu).header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"assigneeId\":" + userId(marcus) + "}"))
                .andExpect(status().isUnprocessableEntity());
        mvc.perform(patch("/api/follow-ups/" + fu).header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"assigneeId\":" + userId(admin) + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignee.name").value("Ava Mitchell"));

        // Another rep can't touch it; an empty body is rejected; completion still works as before.
        mvc.perform(patch("/api/follow-ups/" + fu).header("Authorization", bearer(marcus))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"hijack\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(patch("/api/follow-ups/" + fu).header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(patch("/api/follow-ups/" + fu).header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"completed\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));
    }

    // ------------------------------------------------------------ follow-ups & dashboard

    @Test
    void followUpRulesAndScoping() throws Exception {
        long lead = createLead(sarah, "{}");
        mvc.perform(post("/api/leads/" + lead + "/follow-ups").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Late\",\"dueDate\":\"" + LocalDate.now().minusDays(1) + "\"}"))
                .andExpect(status().isUnprocessableEntity());
        mvc.perform(post("/api/leads/" + lead + "/follow-ups").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Assign to Marcus\",\"dueDate\":\"" + LocalDate.now() + "\",\"assigneeId\":" + userId(marcus) + "}"))
                .andExpect(status().isUnprocessableEntity());

        String created = mvc.perform(post("/api/leads/" + lead + "/follow-ups").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Today call\",\"dueDate\":\"" + LocalDate.now() + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DUE_TODAY"))
                .andReturn().getResponse().getContentAsString();
        long followUpId = json.readTree(created).get("id").asLong();

        mvc.perform(patch("/api/follow-ups/" + followUpId).header("Authorization", bearer(marcus))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"completed\":true}"))
                .andExpect(status().isNotFound());
        mvc.perform(patch("/api/follow-ups/" + followUpId).header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"completed\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));

        mvc.perform(get("/api/follow-ups?status=OVERDUE").header("Authorization", bearer(marcus)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].status", everyItem(is("OVERDUE"))));
    }

    @Test
    void dashboardAndPipelineAreScopedPerUser() throws Exception {
        String adminDash = mvc.perform(get("/api/dashboard").header("Authorization", bearer(admin)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String repDash = mvc.perform(get("/api/dashboard").header("Authorization", bearer(sarah)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        long adminTotal = json.readTree(adminDash).get("totalLeads").asLong();
        long repTotal = json.readTree(repDash).get("totalLeads").asLong();
        org.junit.jupiter.api.Assertions.assertTrue(repTotal < adminTotal);

        mvc.perform(get("/api/pipeline").header("Authorization", bearer(sarah)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(6)))
                .andExpect(jsonPath("$[*].leads[*].owner.name", everyItem(is("Sarah Chen"))));
    }

    // ------------------------------------------------------------ helpers

    private String token(String email, String password) throws Exception {
        String res = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("token").asText();
    }

    private long userId(String token) throws Exception {
        String res = mvc.perform(get("/api/auth/me").header("Authorization", bearer(token)))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("id").asLong();
    }

    private long createLead(String token, String overrides) throws Exception {
        String res = mvc.perform(post("/api/leads").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content(leadJson(uniqueEmail(), overrides)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("id").asLong();
    }

    private void createLeadWithEmail(String token, String email) throws Exception {
        mvc.perform(post("/api/leads").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content(leadJson(email, "{}")))
                .andExpect(status().isCreated());
    }

    private String emailOf(String token, long leadId) throws Exception {
        String res = mvc.perform(get("/api/leads/" + leadId).header("Authorization", bearer(token)))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("email").asText();
    }

    private ResultActions stage(String token, long leadId, String stage, String reason) throws Exception {
        String body = reason == null
                ? "{\"stage\":\"" + stage + "\"}"
                : "{\"stage\":\"" + stage + "\",\"lostReason\":\"" + reason + "\"}";
        return mvc.perform(patch("/api/leads/" + leadId + "/stage").header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String leadJson(String email, String overridesJson) throws Exception {
        var node = json.createObjectNode()
                .put("name", "Test Lead")
                .put("company", "Test Co")
                .put("email", email)
                .put("phone", "+1 555 0100")
                .put("source", "WEBSITE")
                .put("expectedValue", 5000);
        JsonNode overrides = json.readTree(overridesJson);
        overrides.fields().forEachRemaining(e -> node.set(e.getKey(), e.getValue()));
        return json.writeValueAsString(node);
    }

    private static String uniqueEmail() {
        return "lead-" + UUID.randomUUID() + "@test.example";
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
