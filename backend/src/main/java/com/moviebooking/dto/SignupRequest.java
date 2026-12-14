package com.moviebooking.dto;

import jakarta.validation.constraints.*;

public record SignupRequest(@NotBlank String name, @NotBlank @Email String email,
                            @NotNull @Size(min = 8) String password) {
    public SignupRequest {
        if (email != null) email = email.strip();
    }
}
