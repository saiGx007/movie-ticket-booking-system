package com.moviebooking.entity;

import java.time.Instant;

public record Booking(String id, String userId, String showId, String status, Instant expiresAt,
                      Instant startsAt, long total) {
    public boolean expired() {
        return status.equals("EXPIRED") || (status.equals("HELD") && !Instant.now().isBefore(expiresAt));
    }
}
