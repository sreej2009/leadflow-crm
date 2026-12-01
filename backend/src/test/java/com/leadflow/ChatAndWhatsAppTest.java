package com.leadflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.leadflow.service.WhatsAppService;
import com.leadflow.web.WhatsAppWebhookController;
import com.leadflow.whatsapp.CloudApiWhatsAppProvider;
import com.leadflow.whatsapp.DemoWhatsAppProvider;
import com.leadflow.whatsapp.WhatsAppConfig;
import com.leadflow.whatsapp.WhatsAppPhone;
import com.leadflow.whatsapp.WhatsAppProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Internal team chat (user ↔ user) and WhatsApp (user ↔ external lead), plus the AI WhatsApp drafts —
 * through HTTP, security and the database.
 */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:leadflow-test;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
class ChatAndWhatsAppTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired WhatsAppService whatsAppService;

    String admin;
    String sarah;
    String marcus;
    long adminId;
    long sarahId;
    long marcusId;

    @BeforeEach
    void login() throws Exception {
        admin = token("admin@leadflow.io", "admin123");
        sarah = token("sarah@leadflow.io", "sales123");
        marcus = token("marcus@leadflow.io", "sales123");
        adminId = userId(admin);
        sarahId = userId(sarah);
        marcusId = userId(marcus);
    }

    // ================================================================ internal chat

    @Test
    void chatRequiresAuthAndSenderAlwaysComesFromTheToken() throws Exception {
        mvc.perform(get("/api/chat/conversations")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/chat/conversations/" + marcusId + "/messages")
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"x\"}")).andExpect(status().isUnauthorized());

        long before = unread(marcus);
        // A forged senderId in the body is ignored: the sender is Sarah because the token is Sarah's.
        mvc.perform(post("/api/chat/conversations/" + marcusId + "/messages").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"Can you cover my 3pm call?\",\"senderId\":" + adminId + "}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.senderId").value(sarahId))
                .andExpect(jsonPath("$.recipientId").value(marcusId))
                .andExpect(jsonPath("$.mine").value(true))
                .andExpect(jsonPath("$.kind").value("TEXT"));

        assertEquals(before + 1, unread(marcus));
        mvc.perform(get("/api/chat/conversations/" + sarahId + "/messages").header("Authorization", bearer(marcus)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[-1].body").value("Can you cover my 3pm call?"))
                .andExpect(jsonPath("$[-1].mine").value(false));

        // Validation + invalid partners
        mvc.perform(post("/api/chat/conversations/" + marcusId + "/messages").header("Authorization", bearer(sarah))
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"   \"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/chat/conversations/" + sarahId + "/messages").header("Authorization", bearer(sarah))
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"me\"}")).andExpect(status().isUnprocessableEntity());
        mvc.perform(get("/api/chat/conversations/999999/messages").header("Authorization", bearer(sarah)))
                .andExpect(status().isNotFound());
    }

    @Test
    void usersCanOnlyReadTheirOwnConversations() throws Exception {
        String secret = "admin-to-marcus-" + UUID.randomUUID();
        sendChat(admin, marcusId, secret);

        // Marcus and the admin see it; Sarah has no way to reach that conversation.
        assertTrue(threadText(marcus, adminId).contains(secret));
        assertTrue(threadText(admin, marcusId).contains(secret));
        assertFalse(threadText(sarah, adminId).contains(secret));
        assertFalse(threadText(sarah, marcusId).contains(secret));
        mvc.perform(get("/api/chat/conversations").header("Authorization", bearer(sarah)))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString(secret))))
                .andExpect(jsonPath("$[*].user.id", not(hasItem((int) sarahId)))); // never yourself
    }

    @Test
    void unreadCountsAndMarkAsRead() throws Exception {
        sendChat(sarah, adminId, "Quick question about Harbor & Finch");
        sendChat(sarah, adminId, "Second message");
        JsonNode conv = conversationWith(admin, sarahId);
        assertTrue(conv.get("unread").asLong() >= 2);
        assertEquals("Second message", conv.get("lastMessage").get("body").asText());
        assertTrue(unread(admin) >= 2);

        mvc.perform(post("/api/chat/conversations/" + sarahId + "/read").header("Authorization", bearer(admin)))
                .andExpect(status().isNoContent());
        assertEquals(0, conversationWith(admin, sarahId).get("unread").asLong());
        // Sarah sees her messages to the admin as read.
        mvc.perform(get("/api/chat/conversations/" + adminId + "/messages").header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$[-1].readAt", notNullValue()));
    }

    @Test
    void leadSharingChecksBothSenderAndRecipientPermissions() throws Exception {
        long lead = createLead(sarah, "Chloe Martin", 54000, "+91 98765 43210");

        // Share targets: admin can view Sarah's lead, Marcus cannot.
        mvc.perform(get("/api/chat/share-targets?leadId=" + lead).header("Authorization", bearer(sarah)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.user.id == " + adminId + ")].canView").value(hasItem(true)))
                .andExpect(jsonPath("$[?(@.user.id == " + marcusId + ")].canView").value(hasItem(false)));

        // Marcus can't see the lead → he can't share it (same 404 as reading it).
        share(marcus, adminId, "\"leadId\":" + lead).andExpect(status().isNotFound());
        mvc.perform(get("/api/chat/share-targets?leadId=" + lead).header("Authorization", bearer(marcus)))
                .andExpect(status().isNotFound());
        // Sarah can't leak it to Marcus, who isn't allowed to view it.
        share(sarah, marcusId, "\"leadId\":" + lead)
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.message", containsString("Marcus Reed can't view this lead")));
        assertFalse(threadText(marcus, sarahId).contains("Chloe Martin"));

        // Sharing with the admin works and carries the lead card.
        share(sarah, adminId, "\"leadId\":" + lead + ",\"note\":\"Can you join the pricing call?\"")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.kind").value("LEAD"))
                .andExpect(jsonPath("$.body").value("Can you join the pricing call?"))
                .andExpect(jsonPath("$.card.type").value("LEAD"))
                .andExpect(jsonPath("$.card.leadId").value(lead))
                .andExpect(jsonPath("$.card.title").value("Chloe Martin"))
                .andExpect(jsonPath("$.card.company").value("Test Co"))
                .andExpect(jsonPath("$.card.status").value("New"))
                .andExpect(jsonPath("$.card.value").value(54000))
                .andExpect(jsonPath("$.card.ownerName").value("Sarah Chen"));

        // Must name exactly one record.
        share(sarah, adminId, "\"leadId\":" + lead + ",\"projectId\":1").andExpect(status().isBadRequest());
    }

    @Test
    void projectSharingChecksPermissions() throws Exception {
        long lead = createLead(sarah, "Project Share", 90000, null);
        for (String s : List.of("CONTACTED", "QUALIFIED", "PROPOSAL_SENT", "WON")) stage(sarah, lead, s);
        long project = json.readTree(mvc.perform(get("/api/leads/" + lead + "/project").header("Authorization", bearer(sarah)))
                .andReturn().getResponse().getContentAsString()).get("id").asLong();

        share(marcus, adminId, "\"projectId\":" + project).andExpect(status().isNotFound());
        share(sarah, marcusId, "\"projectId\":" + project).andExpect(status().isUnprocessableEntity());
        share(sarah, adminId, "\"projectId\":" + project)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.kind").value("PROJECT"))
                .andExpect(jsonPath("$.card.refId").value(project))
                .andExpect(jsonPath("$.card.leadId").value(lead))
                .andExpect(jsonPath("$.card.status").value("Active"))
                .andExpect(jsonPath("$.card.done").value(0))
                .andExpect(jsonPath("$.card.total").value(3))
                .andExpect(jsonPath("$.card.ownerName").value("Sarah Chen"));
    }

    // ================================================================ WhatsApp

    @Test
    void whatsAppConversationSendHistoryAndTimelineInDemoMode() throws Exception {
        long lead = createLead(sarah, "Ravi Iyer", 40000, "+91 98765 43210");

        mvc.perform(get("/api/leads/" + lead + "/whatsapp").header("Authorization", bearer(sarah)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phoneValid").value(true))
                .andExpect(jsonPath("$.mode").value("DEMO"))
                .andExpect(jsonPath("$.provider").value("demo"))
                .andExpect(jsonPath("$.clickToChatUrl").value("https://wa.me/919876543210"))
                .andExpect(jsonPath("$.messages", hasSize(0)));

        sendWa(sarah, lead, "Hi Ravi, just following up on our call.")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.direction").value("OUTBOUND"))
                .andExpect(jsonPath("$.status").value("DEMO")) // never claims delivery
                .andExpect(jsonPath("$.sentBy.id").value(sarahId));

        mvc.perform(post("/api/leads/" + lead + "/whatsapp/simulate-reply").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"Thanks, call me tomorrow\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.direction").value("INBOUND"))
                .andExpect(jsonPath("$.status").value("RECEIVED"));

        mvc.perform(get("/api/leads/" + lead + "/whatsapp").header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$.messages", hasSize(2)))
                .andExpect(jsonPath("$.messages[0].body").value("Hi Ravi, just following up on our call."))
                .andExpect(jsonPath("$.messages[1].direction").value("INBOUND"));

        mvc.perform(get("/api/leads/" + lead + "/activities").header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$[1].type").value("WHATSAPP_SENT"))
                .andExpect(jsonPath("$[1].message").value("WhatsApp sent [demo — not delivered]: \"Hi Ravi, just following up on our call.\""))
                .andExpect(jsonPath("$[1].actorName").value("Sarah Chen"))
                .andExpect(jsonPath("$[0].type").value("WHATSAPP_RECEIVED"))
                .andExpect(jsonPath("$[0].message", containsString("simulated reply")));

        // Deleting the lead removes its WhatsApp history too.
        mvc.perform(delete("/api/leads/" + lead).header("Authorization", bearer(sarah))).andExpect(status().isNoContent());
    }

    @Test
    void whatsAppEnforcesLeadPermissionsAndPhoneRules() throws Exception {
        long lead = createLead(sarah, "Perm Check", 1000, "+1 415 555 0142");
        mvc.perform(get("/api/leads/" + lead + "/whatsapp").header("Authorization", bearer(marcus)))
                .andExpect(status().isNotFound());
        sendWa(marcus, lead, "hello").andExpect(status().isNotFound());
        mvc.perform(post("/api/leads/" + lead + "/whatsapp/simulate-reply").header("Authorization", bearer(marcus))
                .contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"x\"}")).andExpect(status().isNotFound());
        mvc.perform(get("/api/leads/" + lead + "/whatsapp")).andExpect(status().isUnauthorized());
        sendWa(admin, lead, "Admin can message team leads").andExpect(status().isCreated());
        sendWa(sarah, lead, "").andExpect(status().isBadRequest());

        long noPhone = createLead(sarah, "No Phone", 1000, null);
        mvc.perform(get("/api/leads/" + noPhone + "/whatsapp").header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$.phoneValid").value(false))
                .andExpect(jsonPath("$.clickToChatUrl").value(nullValue()));
        sendWa(sarah, noPhone, "hello")
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.message", startsWith("Phone number required")));

        long shortPhone = createLead(sarah, "Short Phone", 1000, "123456"); // valid lead phone, too short for WhatsApp
        sendWa(sarah, shortPhone, "hello").andExpect(status().isUnprocessableEntity());
    }

    @Test
    void followUpCarriesTheLeadPhoneForTheWhatsAppAction() throws Exception {
        long lead = createLead(sarah, "Follow Wa", 1000, "+44 20 7946 0958");
        mvc.perform(post("/api/leads/" + lead + "/follow-ups").header("Authorization", bearer(sarah))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Proposal follow-up\",\"dueDate\":\"" + java.time.LocalDate.now().plusDays(1) + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.leadPhone").value("+44 20 7946 0958"));
        // The follow-up's WhatsApp button opens the conversation of exactly that lead.
        mvc.perform(get("/api/leads/" + lead + "/whatsapp").header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$.leadId").value(lead))
                .andExpect(jsonPath("$.clickToChatUrl").value("https://wa.me/442079460958"));
    }

    @Test
    void providerConfigurationWebhookAndPhoneRules() throws Exception {
        // Demo by default; Cloud API only when both server-side credentials are present.
        assertInstanceOf(DemoWhatsAppProvider.class, WhatsAppConfig.select(new WhatsAppProperties(null, null, null, null, null)));
        assertInstanceOf(DemoWhatsAppProvider.class, WhatsAppConfig.select(new WhatsAppProperties("token", "", null, null, null)));
        assertInstanceOf(CloudApiWhatsAppProvider.class, WhatsAppConfig.select(new WhatsAppProperties("token", "12345", null, null, null)));

        // Webhook is disabled (404) until the app secret + verify token are configured.
        mvc.perform(get("/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1")).andExpect(status().isNotFound());
        mvc.perform(post("/api/whatsapp/webhook").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isNotFound());

        byte[] body = "{\"entry\":[]}".getBytes(StandardCharsets.UTF_8);
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("app-secret".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String good = "sha256=" + HexFormat.of().formatHex(mac.doFinal(body));
        assertTrue(WhatsAppWebhookController.validSignature(body, good, "app-secret"));
        assertFalse(WhatsAppWebhookController.validSignature(body, good, "other-secret"));
        assertFalse(WhatsAppWebhookController.validSignature(body, "sha256=zz", "app-secret"));
        assertFalse(WhatsAppWebhookController.validSignature(body, null, "app-secret"));

        assertEquals("919876543210", WhatsAppPhone.normalize("+91 98765-43210"));
        assertEquals("442079460958", WhatsAppPhone.normalize("0044 20 7946 0958"));
        assertNull(WhatsAppPhone.normalize("12345"));
        assertNull(WhatsAppPhone.normalize(null));
    }

    @Test
    void inboundWebhookMessagesAttachToTheMatchingLead() throws Exception {
        String phone = "+91 90000 " + String.format("%05d", (int) (Math.random() * 99999));
        long lead = createLead(sarah, "Inbound Lead", 1000, phone);
        String id = "wamid." + UUID.randomUUID();

        assertEquals(lead, whatsAppService.handleIncomingMessage(WhatsAppPhone.normalize(phone), "Yes, let's talk", id).orElseThrow());
        assertTrue(whatsAppService.handleIncomingMessage(WhatsAppPhone.normalize(phone), "dup", id).isEmpty()); // idempotent
        assertTrue(whatsAppService.handleIncomingMessage("10000000000000", "unknown", "wamid.x").isEmpty());

        mvc.perform(get("/api/leads/" + lead + "/whatsapp").header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$.messages", hasSize(1)))
                .andExpect(jsonPath("$.messages[0].direction").value("INBOUND"));
        mvc.perform(get("/api/leads/" + lead + "/activities").header("Authorization", bearer(sarah)))
                .andExpect(jsonPath("$[0].type").value("WHATSAPP_RECEIVED"))
                .andExpect(jsonPath("$[0].message").value("WhatsApp received: \"Yes, let's talk\""));
    }

    // ================================================================ AI + WhatsApp

    @Test
    void aiWhatsAppDraftsUseLeadContextAndAreScoped() throws Exception {
        long lead = createLead(sarah, "Chloe Martin", 54000, "+91 98765 43210");

        // No proposal yet (stage New): the assistant says so instead of inventing one.
        ai(sarah, lead, "whatsapp-proposal", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("DEMO"))
                .andExpect(jsonPath("$.title", startsWith("No proposal on record (stage: New)")));
        ai(sarah, lead, "whatsapp-overdue", null)
                .andExpect(jsonPath("$.title", startsWith("No overdue follow-up on record")));

        for (String s : List.of("CONTACTED", "QUALIFIED", "PROPOSAL_SENT")) stage(sarah, lead, s);
        ai(sarah, lead, "whatsapp-proposal", null)
                .andExpect(jsonPath("$.content").value("Hi Chloe, just following up on the proposal we shared for Test Co. "
                        + "Please let me know if you have any questions. Happy to discuss. — Sarah Chen"));
        ai(sarah, lead, "whatsapp-shorter", "{\"draft\":\"Hi Chloe, a long draft...\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", startsWith("Hi Chloe, quick follow-up on the proposal we shared for Test Co.")));
        ai(sarah, lead, "whatsapp-professional", null)
                .andExpect(jsonPath("$.content", startsWith("Hello Chloe, I hope you are well.")))
                .andExpect(jsonPath("$.content", endsWith("Kind regards, Sarah Chen")));

        // Another rep can't run any AI action on this lead.
        for (String task : List.of("whatsapp-message", "whatsapp-proposal", "whatsapp-overdue", "whatsapp-shorter")) {
            ai(marcus, lead, task, null).andExpect(status().isNotFound());
        }
    }

    // ================================================================ helpers

    private org.springframework.test.web.servlet.ResultActions ai(String token, long lead, String task, String body) throws Exception {
        var req = post("/api/leads/" + lead + "/ai/" + task).header("Authorization", bearer(token));
        if (body != null) req = req.contentType(MediaType.APPLICATION_JSON).content(body);
        return mvc.perform(req);
    }

    private org.springframework.test.web.servlet.ResultActions share(String token, long recipient, String fields) throws Exception {
        return mvc.perform(post("/api/chat/share").header("Authorization", bearer(token)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"recipientId\":" + recipient + "," + fields + "}"));
    }

    private org.springframework.test.web.servlet.ResultActions sendWa(String token, long lead, String body) throws Exception {
        return mvc.perform(post("/api/leads/" + lead + "/whatsapp/messages").header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(java.util.Map.of("body", body))));
    }

    private void sendChat(String token, long to, String body) throws Exception {
        mvc.perform(post("/api/chat/conversations/" + to + "/messages").header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(java.util.Map.of("body", body))))
                .andExpect(status().isCreated());
    }

    private String threadText(String token, long other) throws Exception {
        return mvc.perform(get("/api/chat/conversations/" + other + "/messages").header("Authorization", bearer(token)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private JsonNode conversationWith(String token, long other) throws Exception {
        JsonNode list = json.readTree(mvc.perform(get("/api/chat/conversations").header("Authorization", bearer(token)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        for (JsonNode c : list) if (c.get("user").get("id").asLong() == other) return c;
        throw new AssertionError("no conversation with " + other);
    }

    private long unread(String token) throws Exception {
        return json.readTree(mvc.perform(get("/api/chat/unread").header("Authorization", bearer(token)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("count").asLong();
    }

    private void stage(String token, long lead, String stage) throws Exception {
        mvc.perform(patch("/api/leads/" + lead + "/stage").header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content("{\"stage\":\"" + stage + "\"}")).andExpect(status().isOk());
    }

    private long createLead(String token, String name, int value, String phone) throws Exception {
        String res = mvc.perform(post("/api/leads").header("Authorization", bearer(token)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"" + name + "\",\"company\":\"Test Co\",\"email\":\"" + uniq() + "\""
                                + (phone != null ? ",\"phone\":\"" + phone + "\"" : "")
                                + ",\"source\":\"REFERRAL\",\"expectedValue\":" + value + "}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("id").asLong();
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

    private static String uniq() {
        return "wa-" + UUID.randomUUID().toString().substring(0, 8) + "@test.example";
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
