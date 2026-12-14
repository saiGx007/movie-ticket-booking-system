package com.moviebooking.service;

import com.moviebooking.dto.*;
import com.moviebooking.entity.User;
import com.moviebooking.exception.*;
import com.moviebooking.repository.UserRepository;
import com.moviebooking.security.TokenService;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import static org.springframework.http.HttpStatus.*;

@Service
public class AuthService {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final TokenService tokens;
    private final String dummyHash;

    public AuthService(UserRepository users, PasswordEncoder passwords, TokenService tokens) {
        this.users = users;
        this.passwords = passwords;
        this.tokens = tokens;
        this.dummyHash = passwords.encode(UUID.randomUUID().toString());
    }

    public Profile signup(SignupRequest request) {
        String email = normalize(request.email());
        String hash = passwords.encode(passwordInput(request.password()));
        try {
            return Profile.from(users.saveAndFlush(new User(request.name().strip(), email, hash)));
        } catch (DataIntegrityViolationException ex) {
            if (users.findByEmail(email).isPresent()) {
                throw new AuthException(CONFLICT, "EMAIL_EXISTS", "Email already registered.");
            }
            throw ex;
        }
    }

    public LoginResponse login(LoginRequest request) {
        Optional<User> found = users.findByEmail(normalize(request.email()));
        String hash = found.map(User::getPasswordHash).orElse(dummyHash);
        if (!passwords.matches(passwordInput(request.password()), hash) || found.isEmpty()) {
            throw new AuthException(UNAUTHORIZED, "INVALID_CREDENTIALS", "Incorrect email or password.");
        }
        User user = found.get();
        return new LoginResponse(tokens.issue(user.getId()), Profile.from(user));
    }

    public Profile profile(String id) {
        return users.findById(id).map(Profile::from).orElseThrow(() ->
                new AuthException(UNAUTHORIZED, ApiError.TOKEN.code(), ApiError.TOKEN.message()));
    }

    private String normalize(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    // BCrypt accepts at most 72 bytes. Prehash to support long and Unicode passwords.
    private String passwordInput(String password) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(password.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
