package com.moviebooking.controller;

import com.moviebooking.dto.AdminLoginResponse;
import com.moviebooking.dto.LoginRequest;
import com.moviebooking.service.AdminAuthService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
public class AdminAuthController {
    private final AdminAuthService adminAuth;

    public AdminAuthController(AdminAuthService adminAuth) {
        this.adminAuth = adminAuth;
    }

    @PostMapping("/login")
    public AdminLoginResponse login(@Valid @RequestBody LoginRequest request) {
        return adminAuth.login(request);
    }
}
