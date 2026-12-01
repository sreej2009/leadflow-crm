package com.leadflow.security;

import com.leadflow.domain.Role;

/** The authenticated principal, reconstructed from the JWT on every request. */
public record AuthUser(Long id, String email, Role role) {

    public boolean isAdmin() {
        return role == Role.ADMIN;
    }
}
