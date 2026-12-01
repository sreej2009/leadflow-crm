package com.leadflow.security;

import com.leadflow.domain.User;
import com.leadflow.repository.UserRepository;
import com.leadflow.web.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/** Resolves the signed-in user for the current request. */
@Component
public class CurrentUser {

    private final UserRepository users;

    public CurrentUser(UserRepository users) {
        this.users = users;
    }

    public AuthUser principal() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthUser user)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated.");
        }
        return user;
    }

    public User entity() {
        return users.findById(principal().id())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Your account no longer exists."));
    }

    /**
     * The owner id that must scope every query for this user:
     * a sales rep is always restricted to their own id, an admin is unrestricted (null).
     */
    public Long ownerScope() {
        AuthUser user = principal();
        return user.isAdmin() ? null : user.id();
    }
}
