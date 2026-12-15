package com.moviebooking.service;

import com.moviebooking.dto.AdminLoginResponse;
import com.moviebooking.dto.LoginRequest;
import com.moviebooking.exception.AuthException;
import com.moviebooking.security.TokenService;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import static org.springframework.http.HttpStatus.UNAUTHORIZED;

@Service
public class AdminAuthService {
    private final String email;
    private final String passwordHash;
    private final PasswordEncoder passwords;
    private final TokenService tokens;

    public AdminAuthService(@Value("${app.admin.email}") String email,
                            @Value("${app.admin.password}") String password,
                            PasswordEncoder passwords, TokenService tokens) {
        if (email.isBlank() || password.isBlank()) {
            throw new IllegalStateException("ADMIN_EMAIL and ADMIN_PASSWORD must be configured.");
        }
        this.email = normalize(email);
        this.passwords = passwords;
        this.passwordHash = passwords.encode(password);
        this.tokens = tokens;
    }

    public AdminLoginResponse login(LoginRequest request) {
        boolean validPassword = passwords.matches(request.password(), passwordHash);
        if (!validPassword || !email.equals(normalize(request.email()))) {
            throw new AuthException(UNAUTHORIZED, "INVALID_CREDENTIALS", "Incorrect email or password.");
        }
        return new AdminLoginResponse(tokens.issueAdmin(email), email);
    }

    private static String normalize(String value) {
        return value.strip().toLowerCase(Locale.ROOT);
    }
}
