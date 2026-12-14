package com.moviebooking.exception;

import java.util.List;

public class CheckoutException extends RuntimeException {
    public final int status;
    public final String code;
    public final List<String> seats;

    public CheckoutException(int status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
        this.seats = List.of();
    }

    public CheckoutException(List<String> seats) {
        super("Selected seats are no longer available.");
        this.status = 409;
        this.code = "SEAT_UNAVAILABLE";
        this.seats = seats;
    }

    public static CheckoutException forbidden() {
        return new CheckoutException(403, "FORBIDDEN", "Access denied.");
    }

    public static CheckoutException invalid() {
        return new CheckoutException(400, "INVALID_INPUT", "Check the request and booking state.");
    }

    public static class Expired extends CheckoutException {
        public Expired() {
            super(410, "HOLD_EXPIRED", "This seat hold has expired.");
        }
    }
}
