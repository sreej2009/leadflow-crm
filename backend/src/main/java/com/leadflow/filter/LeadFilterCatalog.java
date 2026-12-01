package com.leadflow.filter;

import com.leadflow.domain.LeadSource;
import com.leadflow.domain.LeadStage;
import com.leadflow.repository.UserRepository;
import com.leadflow.security.CurrentUser;
import com.leadflow.web.dto.LeadSearchDtos.FilterFieldDto;
import com.leadflow.web.dto.LeadSearchDtos.Option;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;

/**
 * Field metadata for the advanced filter UI. The backend is the single source of truth for which
 * operators each field accepts, so the client never offers e.g. "greater than" for Company.
 */
@Component
public class LeadFilterCatalog {

    private final UserRepository users;
    private final CurrentUser currentUser;

    public LeadFilterCatalog(UserRepository users, CurrentUser currentUser) {
        this.users = users;
        this.currentUser = currentUser;
    }

    public List<FilterFieldDto> fields() {
        boolean admin = currentUser.principal().isAdmin();
        return Arrays.stream(LeadFilterField.values())
                // Reps only ever see their own leads, so an Owner filter would be meaningless for them.
                .filter(f -> admin || f != LeadFilterField.OWNER)
                .map(f -> new FilterFieldDto(
                        f.name(), f.label(), f.type().name(),
                        f.operators().stream().map(o -> new Option(o.name(), o.label())).toList(),
                        options(f)))
                .toList();
    }

    private List<Option> options(LeadFilterField field) {
        return switch (field) {
            case STAGE -> Arrays.stream(LeadStage.values()).map(s -> new Option(s.name(), s.label())).toList();
            case SOURCE -> Arrays.stream(LeadSource.values()).map(s -> new Option(s.name(), s.label())).toList();
            case OWNER -> users.findAll(Sort.by("name")).stream()
                    .map(u -> new Option(String.valueOf(u.getId()), u.getName())).toList();
            case FOLLOW_UP_STATUS -> List.of(
                    new Option("OVERDUE", "Has overdue follow-up"),
                    new Option("DUE_TODAY", "Has follow-up due today"),
                    new Option("UPCOMING", "Has upcoming follow-up"),
                    new Option("NONE", "No open follow-ups"));
            default -> List.of();
        };
    }
}
