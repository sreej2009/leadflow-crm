package com.leadflow.service;

import com.leadflow.csv.Csv;
import com.leadflow.domain.Lead;
import com.leadflow.domain.LeadSource;
import com.leadflow.domain.LeadStage;
import com.leadflow.domain.User;
import com.leadflow.repository.LeadRepository;
import com.leadflow.repository.UserRepository;
import com.leadflow.security.CurrentUser;
import com.leadflow.web.dto.ImportDtos.ImportResult;
import com.leadflow.web.dto.ImportDtos.RowError;
import com.leadflow.web.dto.LeadDtos.CreateLeadRequest;
import com.leadflow.web.error.ApiException;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;

/**
 * CSV lead import. Every row is validated with the same rules as the Add Lead form (Bean Validation on
 * CreateLeadRequest) plus duplicate, owner-permission and stage rules. Valid rows are imported; invalid
 * rows are skipped and reported with their line number. A row is never partially imported.
 */
@Service
public class LeadImportService {

    static final int MAX_ROWS = 2000;

    private static final Map<String, String> HEADER_ALIASES = Map.ofEntries(
            Map.entry("name", "name"), Map.entry("leadname", "name"), Map.entry("lead", "name"),
            Map.entry("company", "company"),
            Map.entry("email", "email"),
            Map.entry("phone", "phone"),
            Map.entry("source", "source"),
            Map.entry("expecteddealvalue", "value"), Map.entry("expectedvalue", "value"),
            Map.entry("dealvalue", "value"), Map.entry("value", "value"),
            Map.entry("stage", "stage"),
            Map.entry("owner", "owner"), Map.entry("owneremail", "owner"),
            Map.entry("lostreason", "lostReason"));

    private static final List<String> REQUIRED = List.of("name", "company", "email", "source", "value");

    private final LeadService leadService;
    private final LeadRepository leads;
    private final UserRepository users;
    private final CurrentUser currentUser;
    private final Validator validator;

    public LeadImportService(LeadService leadService, LeadRepository leads, UserRepository users,
                             CurrentUser currentUser, Validator validator) {
        this.leadService = leadService;
        this.leads = leads;
        this.users = users;
        this.currentUser = currentUser;
        this.validator = validator;
    }

    @Transactional
    public ImportResult importCsv(String content) {
        List<Csv.Record> records;
        try {
            records = Csv.parse(content);
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("Could not read the CSV file: " + e.getMessage());
        }
        if (records.isEmpty()) {
            throw ApiException.badRequest("The file is empty. Add a header row and at least one lead.");
        }

        Map<String, Integer> columns = mapHeader(records.get(0));
        List<Csv.Record> rows = records.subList(1, records.size());
        if (rows.isEmpty()) {
            throw ApiException.badRequest("The file has a header but no lead rows.");
        }
        if (rows.size() > MAX_ROWS) {
            throw ApiException.badRequest("Import up to " + MAX_ROWS + " leads per file (this file has " + rows.size() + ").");
        }

        User actor = currentUser.entity();
        List<User> team = users.findAll();
        Set<String> emailsInFile = new HashSet<>();
        List<RowError> errors = new ArrayList<>();
        List<Long> importedIds = new ArrayList<>();

        for (Csv.Record r : rows) {
            try {
                Lead lead = importRow(r, columns, actor, team, emailsInFile);
                importedIds.add(lead.getId());
            } catch (RowRejected e) {
                errors.add(new RowError(r.line(), e.getMessage()));
            }
        }
        return new ImportResult(rows.size(), importedIds.size(), errors.size(), errors, importedIds);
    }

    private Lead importRow(Csv.Record r, Map<String, Integer> col, User actor, List<User> team, Set<String> emailsInFile) {
        String name = value(r, col, "name");
        String company = value(r, col, "company");
        String email = value(r, col, "email");
        String phone = value(r, col, "phone");
        String sourceRaw = value(r, col, "source");
        String valueRaw = value(r, col, "value");
        String stageRaw = value(r, col, "stage");
        String ownerRaw = value(r, col, "owner");
        String lostReason = value(r, col, "lostReason");

        if (name.isEmpty()) throw new RowRejected("Missing name");
        if (company.isEmpty()) throw new RowRejected("Missing company");
        if (email.isEmpty()) throw new RowRejected("Missing email");

        LeadSource source = parseEnum(LeadSource.class, sourceRaw, "source",
                Arrays.stream(LeadSource.values()).map(LeadSource::label).toList());
        LeadStage stage = stageRaw.isEmpty() ? LeadStage.NEW
                : parseEnum(LeadStage.class, stageRaw, "stage", Arrays.stream(LeadStage.values()).map(LeadStage::label).toList());

        BigDecimal value;
        try {
            value = new BigDecimal(valueRaw.replace(",", "").replace("₹", "").trim());
        } catch (NumberFormatException e) {
            throw new RowRejected(valueRaw.isEmpty() ? "Missing expected deal value" : "Invalid expected deal value \"" + valueRaw + "\"");
        }

        // Same field rules as the Add Lead form.
        CreateLeadRequest req = new CreateLeadRequest(name, company, email, phone.isEmpty() ? null : phone, source, value, null);
        Set<ConstraintViolation<CreateLeadRequest>> violations = validator.validate(req);
        if (!violations.isEmpty()) {
            throw new RowRejected(violations.stream().map(ConstraintViolation::getMessage).sorted().findFirst().orElse("Invalid row"));
        }

        User owner = resolveOwner(ownerRaw, actor, team);

        // Stage rules (same as the workflow): Won needs a value, Lost needs a reason.
        if (stage == LeadStage.WON && value.signum() <= 0) throw new RowRejected("Won leads need an expected deal value greater than 0");
        if (stage == LeadStage.LOST && lostReason.isEmpty()) throw new RowRejected("Lost leads need a lostReason");

        String normalized = LeadService.normalizeEmail(email);
        if (!emailsInFile.add(normalized)) throw new RowRejected("Duplicate email " + normalized + " (repeated in this file)");
        if (leads.existsByEmailIgnoreCase(normalized)) throw new RowRejected("Duplicate email " + normalized + " (lead already exists)");

        return leadService.importRow(req, owner, stage, lostReason, actor);
    }

    /** Reps may only import their own leads; admins may assign any team member (by email or name). */
    private User resolveOwner(String ownerRaw, User actor, List<User> team) {
        if (ownerRaw.isEmpty()) return actor;
        User owner = team.stream()
                .filter(u -> u.getEmail().equalsIgnoreCase(ownerRaw) || u.getName().equalsIgnoreCase(ownerRaw))
                .findFirst()
                .orElseThrow(() -> new RowRejected("Invalid owner \"" + ownerRaw + "\" (not a team member)"));
        if (!actor.isAdmin() && !owner.getId().equals(actor.getId())) {
            throw new RowRejected("Sales reps can only import their own leads (owner \"" + ownerRaw + "\")");
        }
        return owner;
    }

    private Map<String, Integer> mapHeader(Csv.Record header) {
        Map<String, Integer> columns = new HashMap<>();
        for (int i = 0; i < header.fields().size(); i++) {
            String key = header.get(i).toLowerCase(Locale.ROOT).replaceAll("[^a-z]", "");
            String field = HEADER_ALIASES.get(key);
            if (field != null) columns.putIfAbsent(field, i);
        }
        List<String> missing = REQUIRED.stream().filter(f -> !columns.containsKey(f)).toList();
        if (!missing.isEmpty()) {
            throw ApiException.badRequest("Missing required column(s): "
                    + String.join(", ", missing.stream().map(f -> f.equals("value") ? "expectedDealValue" : f).toList())
                    + ". Expected header: name,company,email,phone,source,expectedDealValue,stage,owner,lostReason");
        }
        return columns;
    }

    private static String value(Csv.Record r, Map<String, Integer> col, String field) {
        Integer i = col.get(field);
        return i == null ? "" : r.get(i);
    }

    /** Accepts enum names (COLD_CALL) and labels (Cold Call), case-insensitive. */
    private static <E extends Enum<E>> E parseEnum(Class<E> type, String raw, String what, List<String> labels) {
        if (raw.isEmpty()) throw new RowRejected("Missing " + what);
        String key = raw.trim().toUpperCase(Locale.ROOT).replace(' ', '_').replace('-', '_');
        try {
            return Enum.valueOf(type, key);
        } catch (IllegalArgumentException e) {
            throw new RowRejected("Invalid " + what + " \"" + raw + "\" (use " + String.join(", ", labels) + ")");
        }
    }

    /** Signals a rejected row; never escapes this service. */
    private static final class RowRejected extends RuntimeException {
        RowRejected(String message) {
            super(message, null, false, false);
        }
    }
}
