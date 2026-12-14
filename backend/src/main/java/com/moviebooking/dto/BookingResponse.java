package com.moviebooking.dto;

import java.time.Instant;
import java.util.List;

public record BookingResponse(
        String bookingId,
        String showId,
        String title,
        String theatre,
        String screen,
        Instant startsAt,
        List<String> seatIds,
        String status,
        long totalPaise,
        String emailStatus,
        String refundStatus,
        String transactionId,
        String paymentMethod) {
}
