package com.moviebooking.exception;

import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import org.springframework.web.context.request.WebRequest;

@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {
    @ExceptionHandler(CheckoutException.class)
    ResponseEntity<?> checkout(CheckoutException ex) {
        if (!ex.seats.isEmpty()) {
            return ResponseEntity.status(ex.status).body(java.util.Map.of(
                    "code", ex.code, "message", ex.getMessage(), "seatIds", ex.seats));
        }
        return ResponseEntity.status(ex.status).body(new ApiError(ex.code, ex.getMessage()));
    }

    @ExceptionHandler(ShowNotFoundException.class)
    ResponseEntity<ApiError> missingShow() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ApiError("SHOW_NOT_FOUND", "Show not found."));
    }

    @ExceptionHandler(AuthException.class)
    ResponseEntity<ApiError> auth(AuthException ex) {
        return ResponseEntity.status(ex.status).body(new ApiError(ex.code, ex.getMessage()));
    }

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return new ResponseEntity<>(new ApiError("INVALID_INPUT", "Check the request fields."), headers, status);
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> unexpected(Exception ex) {
        logger.error("Request failed: " + ex.getClass().getSimpleName());
        return ResponseEntity.internalServerError().body(new ApiError("INTERNAL_ERROR", "Please try again."));
    }
}
