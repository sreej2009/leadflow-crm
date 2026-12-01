package com.leadflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.leadflow.csv.Csv;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Part C: AI assistant, Won → Project, CSV import, CSV export — through HTTP, security and the database.
 */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:leadflow-test;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class PartCFeaturesTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    String admin;
    String sarah;
    String marcus;

    @BeforeEach
    void login() throws Exception {
        admin = token("admin@leadflow.io", "admin123");
        sarah = token("sarah@leadflow.io", "sales123");
        marcus = token("marcus@leadflow.io", "sales123");
    }

    // ------------------------------------------------------------ AI assistant

    @Test
    void aiAssistantUsesLeadContextInDemoModeAndIsScoped() throws Exception {
        long lead = createLead(sarah, "Ravi Kumar", 75000);
        createFollowUp(sarah, lead, "Call: confirm budget");

        mvc.perform(post("/api/leads/" + lead + "/ai/next-step").header("Authorization", bearer(sarah)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("DEMO"))
                .andExpect(jsonPath("$.provider").value("demo"))
                .andExpect(jsonPath("$.title").value("Make first contact with Ravi"))
                .andExpect(jsonPath("$.content", containsString("Expected deal value: ₹75,000")))
                .andExpect(jsonPath("$.content", containsString("Open follow-ups: 1")));

        mvc.perform(post("/api/leads/" + lead + "/ai/follow-up-email").header("Authorization", bearer(sarah)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.subject", not(emptyOrNullString())))
                .andExpect(jsonPath("$.content", startsWith("Hi Ravi,")))
                .andExpect(jsonPath("$.content", containsString("Sarah Chen")));

        mvc.perform(post("/api/leads/" + lead + "/ai/whatsapp-message").header("Authorization", bearer(sarah)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", startsWith("Hi Ravi")));

        // Only authorized lead IDs: another rep gets the same 404 as for the lead itself.
        mvc.perform(post("/api/leads/" + lead + "/ai/next-step").header("Authorization", bearer(marcus)))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/leads/" + lead + "/ai/unknown").header("Authorization", bearer(sarah)))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/leads/" + lead + "/ai/next-step")).andExpect(status().isUnauthorized());
    }

    // ------------------------------------------------------------ Won → Project

    @Test
    void winningALeadCreatesOneProjectWithStarterChecklist() throws Exception {
        long lead = createLead(sarah, "Won Lead", 120000);
        for (String s : List.of("CONTACTED", "QUALIFIED", "PROPOSAL_SENT", "WON")) stage(sarah, lead, s);

        String body = mvc.perform(get("/api/leads/" + lead + "/project").header("Authorization", bearer(sarah)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.owner.name").value("Sarah Chen"))
                .andExpect(jsonPath("$.leadId").value(lead))
                .andExpect(jsonPath("$.tasks[*].title", contains("Kickoff call", "Collect requirements", "Send invoice")))
                .andReturn().getResponse().getContentAsString();
        JsonNode project = json.readTree(body);
        long projectId = project.get("id").asLong();

        mvc.perform(get("/api/leads/" + lead + "/activities").header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$[0].type").value("PROJECT_CREATED"));

        // Won is final: re-sending Won is rejected, so no second project can be created.
        stage(sarah, lead, "WON", 422);
        String all = mvc.perform(get("/api/projects").header("Authorization", bearer(admin)))
                .andReturn().getResponse().getContentAsString();
        assertEquals(1, count(json.readTree(all), "leadId", lead));

        // Permissions: other rep can't see it; admin can.
        mvc.perform(get("/api/projects/" + projectId).header("Authorization", bearer(marcus))).andExpect(status().isNotFound());
        mvc.perform(get("/api/leads/" + lead + "/project").header("Authorization", bearer(marcus))).andExpect(status().isNotFound());
        mvc.perform(patch("/api/projects/" + projectId + "/tasks/" + project.get("tasks").get(0).get("id").asLong())
                        .header("Authorization", bearer(marcus)).contentType(MediaType.APPLICATION_JSON).content("{\"done\":true}"))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/projects/" + projectId).header("Authorization", bearer(admin))).andExpect(status().isOk());
        assertEquals(0, count(json.readTree(mvc.perform(get("/api/projects").header("Authorization", bearer(marcus)))
                .andReturn().getResponse().getContentAsString()), "leadId", lead));

        // Completing every checklist item completes the project.
        for (JsonNode t : project.get("tasks")) {
            mvc.perform(patch("/api/projects/" + projectId + "/tasks/" + t.get("id").asLong()).header("Authorization", bearer(sarah))
                    .contentType(MediaType.APPLICATION_JSON).content("{\"done\":true}")).andExpect(status().isOk());
        }
        mvc.perform(get("/api/projects/" + projectId).header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.doneCount").value(3));

        // Project follows the lead on reassignment, and is removed with the lead.
        mvc.perform(patch("/api/leads/" + lead + "/owner").header("Authorization", bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content("{\"ownerId\":" + userId(marcus) + "}")).andExpect(status().isOk());
        mvc.perform(get("/api/projects/" + projectId).header("Authorization", bearer(marcus)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.owner.name").value("Marcus Reed"));
        mvc.perform(delete("/api/leads/" + lead).header("Authorization", bearer(admin))).andExpect(status().isNoContent());
        mvc.perform(get("/api/projects/" + projectId).header("Authorization", bearer(admin))).andExpect(status().isNotFound());
    }

    @Test
    void failedWonTransitionCreatesNoProject() throws Exception {
        long lead = createLead(sarah, "Zero Value", 0);
        for (String s : List.of("CONTACTED", "QUALIFIED", "PROPOSAL_SENT")) stage(sarah, lead, s);
        stage(sarah, lead, "WON", 422);
        mvc.perform(get("/api/leads/" + lead + "/project").header("Authorization", bearer(sarah))).andExpect(status().isNotFound());
    }

    // ------------------------------------------------------------ CSV import

    @Test
    void csvImportImportsValidRowsAndReportsEachFailedRow() throws Exception {
        String existing = uniq("existing");
        createLeadWithEmail(sarah, existing);
        String dup = uniq("dup");
        String won = uniq("won");
        String csv = String.join("\n",
                "name,company,email,phone,source,expectedDealValue,stage,owner,lostReason",
                "Asha Rao,\"Acme, Inc.\"," + uniq("a") + ",+91 98765 43210,Website,250000,Qualified,,",     // 2 ok (quoted comma)
                "No Company,," + uniq("b") + ",,Referral,1000,,,",                                         // 3 missing company
                "Bad Stage,Co," + uniq("c") + ",,Referral,1000,Negotiation,,",                             // 4 invalid stage
                "Existing,Co," + existing.toUpperCase() + ",,Referral,1000,,,",                            // 5 duplicate (DB)
                "First,Co," + dup + ",,Cold Call,500,,,",                                                  // 6 ok
                "Second,Co," + dup + ",,Cold Call,500,,,",                                                 // 7 duplicate (in file)
                "Bad Owner,Co," + uniq("d") + ",,Other,500,,nobody@nowhere.io,",                           // 8 invalid owner
                "Won Zero,Co," + uniq("e") + ",,Other,0,Won,,",                                            // 9 won needs value
                "Lost No Reason,Co," + uniq("f") + ",,Other,100,Lost,,",                                   // 10 lost needs reason
                "Bad Email,Co,not-an-email,,Other,100,,,",                                                 // 11 invalid email
                "Big Win,Winner Co," + won + ",,REFERRAL,90000,WON,marcus@leadflow.io,");                  // 12 ok (admin assigns)

        mvc.perform(importCsv(admin, csv))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRows").value(11))
                .andExpect(jsonPath("$.imported").value(3))
                .andExpect(jsonPath("$.failed").value(8))
                .andExpect(jsonPath("$.errors[*].row", contains(3, 4, 5, 7, 8, 9, 10, 11)))
                .andExpect(jsonPath("$.errors[0].message").value("Missing company"))
                .andExpect(jsonPath("$.errors[1].message", containsString("Invalid stage")))
                .andExpect(jsonPath("$.errors[2].message", containsString("lead already exists")))
                .andExpect(jsonPath("$.errors[3].message", containsString("repeated in this file")))
                .andExpect(jsonPath("$.errors[4].message", containsString("Invalid owner")))
                .andExpect(jsonPath("$.errors[5].message", containsString("greater than 0")))
                .andExpect(jsonPath("$.errors[6].message", containsString("lostReason")))
                .andExpect(jsonPath("$.errors[7].message").value("Enter a valid email address"));

        // Imported rows exist with the right data; the imported Won lead got its project.
        JsonNode bigWin = searchOne(admin, won);
        assertEquals("WON", bigWin.get("stage").asText());
        assertEquals("Marcus Reed", bigWin.get("owner").get("name").asText());
        mvc.perform(get("/api/leads/" + bigWin.get("id").asLong() + "/project").header("Authorization", bearer(marcus)))
                .andExpect(status().isOk());
        assertEquals("Acme, Inc.", searchOne(admin, "Asha Rao").get("company").asText());
    }

    @Test
    void csvImportEnforcesOwnerPermissionsAndFileRules() throws Exception {
        String csv = "name,company,email,source,expectedDealValue,owner\n"
                + "Mine,Co," + uniq("m1") + ",Website,100,sarah@leadflow.io\n"
                + "Blank Owner,Co," + uniq("m2") + ",Website,100,\n"
                + "Not Mine,Co," + uniq("m3") + ",Website,100,marcus@leadflow.io\n";
        String res = mvc.perform(importCsv(sarah, csv))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imported").value(2))
                .andExpect(jsonPath("$.errors[0].row").value(4))
                .andExpect(jsonPath("$.errors[0].message", containsString("only import their own leads")))
                .andReturn().getResponse().getContentAsString();
        for (JsonNode id : json.readTree(res).get("importedLeadIds")) {
            mvc.perform(get("/api/leads/" + id.asLong()).header("Authorization", bearer(sarah)))
                    .andExpect(jsonPath("$.owner.name").value("Sarah Chen"));
        }

        mvc.perform(importCsv(sarah, "name,email\nx,y@z.io")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("Missing required column")));
        mvc.perform(multipart("/api/leads/import").file(new MockMultipartFile("file", "leads.txt", "text/plain", "a".getBytes()))
                .header("Authorization", bearer(sarah))).andExpect(status().isBadRequest());
        mvc.perform(importCsv(sarah, "name,company,email,source,expectedDealValue\n")).andExpect(status().isBadRequest());
    }

    // ------------------------------------------------------------ CSV export

    @Test
    void exportRespectsPermissionsFiltersAndEscaping() throws Exception {
        String tricky = uniq("tricky");
        mvc.perform(post("/api/leads").header("Authorization", bearer(sarah)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"=HYPERLINK(\\\"x\\\")\",\"company\":\"Quote \\\"Co\\\", Ltd\",\"email\":\"" + tricky
                        + "\",\"source\":\"WEBSITE\",\"expectedValue\":12345.5}")).andExpect(status().isCreated());

        // Sarah: only her own leads, whatever she asks for.
        List<Csv.Record> mine = export(sarah, "{}");
        assertEquals("Lead Name", mine.get(0).get(0));
        assertTrue(mine.size() > 1);
        mine.subList(1, mine.size()).forEach(r -> assertEquals("sarah@leadflow.io", r.get(8)));
        assertEquals(1, export(sarah, "{\"ownerId\":" + userId(marcus) + "}").size(), "rep asking for Marcus's leads gets only the header");

        // Escaping round-trips through a CSV parser; formulas are neutralised; numbers stay machine-readable.
        Csv.Record row = mine.stream().filter(r -> r.get(2).equals(tricky)).findFirst().orElseThrow();
        assertEquals("'=HYPERLINK(\"x\")", row.get(0));
        assertEquals("Quote \"Co\", Ltd", row.get(1));
        assertEquals("12345.5", row.get(5));

        // Filters: quick stage filter and advanced conditions.
        export(sarah, "{\"stage\":\"NEW\"}").stream().skip(1).forEach(r -> assertEquals("New", r.get(6)));
        List<Csv.Record> big = export(admin, "{\"match\":\"ALL\",\"conditions\":[{\"field\":\"EXPECTED_VALUE\",\"operator\":\"GT\",\"value\":\"50000\"}]}");
        assertTrue(big.size() > 1);
        big.stream().skip(1).forEach(r -> assertTrue(Double.parseDouble(r.get(5)) > 50000));

        // Admin can export a specific rep's leads.
        List<Csv.Record> marcusLeads = export(admin, "{\"ownerId\":" + userId(marcus) + "}");
        assertTrue(marcusLeads.size() > 1);
        marcusLeads.stream().skip(1).forEach(r -> assertEquals("marcus@leadflow.io", r.get(8)));

        mvc.perform(post("/api/leads/export").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
    }

    // ------------------------------------------------------------ helpers

    private List<Csv.Record> export(String token, String body) throws Exception {
        MvcResult res = mvc.perform(post("/api/leads/export").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("leadflow-leads-")))
                .andExpect(content().contentTypeCompatibleWith("text/csv"))
                .andReturn();
        List<Csv.Record> rows = Csv.parse(new String(res.getResponse().getContentAsByteArray(), StandardCharsets.UTF_8));
        assertEquals(String.valueOf(rows.size() - 1), res.getResponse().getHeader("X-Export-Count"));
        return rows;
    }

    private org.springframework.test.web.servlet.RequestBuilder importCsv(String token, String csv) {
        return multipart("/api/leads/import")
                .file(new MockMultipartFile("file", "leads.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8)))
                .header("Authorization", bearer(token));
    }

    private JsonNode searchOne(String token, String q) throws Exception {
        String res = mvc.perform(post("/api/leads/search").header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content("{\"q\":\"" + q + "\"}")).andReturn().getResponse().getContentAsString();
        JsonNode content = json.readTree(res).get("content");
        assertEquals(1, content.size(), "expected exactly one lead for " + q);
        return content.get(0);
    }

    private static int count(JsonNode array, String field, long value) {
        int n = 0;
        for (JsonNode n2 : array) if (n2.get(field).asLong() == value) n++;
        return n;
    }

    private void stage(String token, long lead, String stage) throws Exception {
        stage(token, lead, stage, 200);
    }

    private void stage(String token, long lead, String stage, int expected) throws Exception {
        mvc.perform(patch("/api/leads/" + lead + "/stage").header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content("{\"stage\":\"" + stage + "\"}"))
                .andExpect(status().is(expected));
    }

    private long createLead(String token, String name, int value) throws Exception {
        String res = mvc.perform(post("/api/leads").header("Authorization", bearer(token)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\",\"company\":\"Test Co\",\"email\":\"" + uniq("lead")
                                + "\",\"source\":\"REFERRAL\",\"expectedValue\":" + value + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("id").asLong();
    }

    private void createLeadWithEmail(String token, String email) throws Exception {
        mvc.perform(post("/api/leads").header("Authorization", bearer(token)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Existing\",\"company\":\"Co\",\"email\":\"" + email + "\",\"source\":\"WEBSITE\",\"expectedValue\":1}"))
                .andExpect(status().isCreated());
    }

    private void createFollowUp(String token, long lead, String title) throws Exception {
        mvc.perform(post("/api/leads/" + lead + "/follow-ups").header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"" + title + "\",\"dueDate\":\"" + java.time.LocalDate.now().plusDays(2) + "\"}"))
                .andExpect(status().isCreated());
    }

    private String token(String email, String password) throws Exception {
        String res = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("token").asText();
    }

    private long userId(String token) throws Exception {
        return json.readTree(mvc.perform(get("/api/auth/me").header("Authorization", bearer(token)))
                .andReturn().getResponse().getContentAsString()).get("id").asLong();
    }

    private static String uniq(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@test.example";
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
