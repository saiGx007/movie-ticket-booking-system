package com.moviebooking.exception;

import java.util.List;
import org.springframework.http.HttpStatus;

public class DomainException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final List<String> seatIds;

    public DomainException(HttpStatus status, String code, String message) {
        this(status, code, message, null);
    }

    public DomainException(HttpStatus status, String code, String message, List<String> seatIds) {
        super(message);
        this.status = status;
        this.code = code;
        this.seatIds = seatIds == null ? null : List.copyOf(seatIds);
    }

    public HttpStatus getStatus() { return status; }
    public String getCode() { return code; }
    public List<String> getSeatIds() { return seatIds; }
}
