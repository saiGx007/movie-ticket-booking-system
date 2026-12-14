package com.moviebooking.exception;

import org.springframework.http.HttpStatus;

public class AuthException extends RuntimeException {
    final HttpStatus status;
    final String code;

    public AuthException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}
