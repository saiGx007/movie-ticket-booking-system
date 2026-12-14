package com.moviebooking.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiError(String code, String message, List<String> seatIds) {
    public ApiError(String code, String message) {
        this(code, message, null);
    }

    public static final ApiError TOKEN = new ApiError("TOKEN_EXPIRED", "Sign in again.");
}
