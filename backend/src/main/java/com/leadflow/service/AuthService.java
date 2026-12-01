package com.leadflow.service;

import com.leadflow.domain.User;
import com.leadflow.repository.UserRepository;
import com.leadflow.security.JwtService;
import com.leadflow.web.dto.AuthDtos.LoginRequest;
import com.leadflow.web.dto.AuthDtos.LoginResponse;
import com.leadflow.web.dto.UserDto;
import com.leadflow.web.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(UserRepository users, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional(readOnly = true)
    public LoginResponse login(LoginRequest req) {
        // Same message for unknown email and wrong password, to avoid account enumeration.
        User user = users.findByEmailIgnoreCase(req.email().trim())
                .filter(u -> passwordEncoder.matches(req.password(), u.getPasswordHash()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password."));
        return new LoginResponse(jwtService.issue(user), UserDto.from(user));
    }
}
