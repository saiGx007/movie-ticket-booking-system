package com.moviebooking.exception;

public record ApiError(String code, String message) {
    public static final ApiError TOKEN = new ApiError("TOKEN_EXPIRED", "Sign in again.");
}
