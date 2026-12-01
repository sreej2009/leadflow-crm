package com.leadflow.web;

import com.leadflow.repository.UserRepository;
import com.leadflow.security.CurrentUser;
import com.leadflow.service.AuthService;
import com.leadflow.web.dto.AuthDtos.LoginRequest;
import com.leadflow.web.dto.AuthDtos.LoginResponse;
import com.leadflow.web.dto.UserDto;
import jakarta.validation.Valid;
import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class AuthController {

    private final AuthService authService;
    private final CurrentUser currentUser;
    private final UserRepository users;

    public AuthController(AuthService authService, CurrentUser currentUser, UserRepository users) {
        this.authService = authService;
        this.currentUser = currentUser;
        this.users = users;
    }

    @PostMapping("/auth/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest req) {
        return authService.login(req);
    }

    @GetMapping("/auth/me")
    public UserDto me() {
        return UserDto.from(currentUser.entity());
    }

    /** Team directory, used for owner filters and assignee pickers. */
    @GetMapping("/users")
    public List<UserDto> users() {
        return users.findAll(Sort.by("name")).stream().map(UserDto::from).toList();
    }
}
