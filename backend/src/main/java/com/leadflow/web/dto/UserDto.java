package com.leadflow.web.dto;

import com.leadflow.domain.Role;
import com.leadflow.domain.User;

public record UserDto(Long id, String name, String email, Role role) {

    public static UserDto from(User user) {
        return user == null ? null : new UserDto(user.getId(), user.getName(), user.getEmail(), user.getRole());
    }
}
