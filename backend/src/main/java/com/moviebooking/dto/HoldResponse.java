package com.moviebooking.dto;

import java.time.Instant;
import java.util.List;

public record HoldResponse(
        String bookingId,
        String showId,
        List<String> seatIds,
        String status,
        Instant expiresAt,
        long subtotalPaise,
        long feePaise,
        long gstPaise,
        long totalPaise) {
}
