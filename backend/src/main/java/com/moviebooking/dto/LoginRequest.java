package com.moviebooking.dto;

import jakarta.validation.constraints.*;

public record LoginRequest(@NotBlank @Email String email, @NotNull String password) {
    public LoginRequest {
        if (email != null) email = email.strip();
    }
}
