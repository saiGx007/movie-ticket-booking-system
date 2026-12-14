package com.moviebooking.dto;

import java.time.Instant;
import java.util.List;

public record BookingSummaryResponse(
        String bookingId,
        String showId,
        String title,
        Instant startsAt,
        List<String> seatIds,
        String status,
        long totalPaise) {
}
