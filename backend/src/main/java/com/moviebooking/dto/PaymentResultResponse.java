package com.moviebooking.dto;

public record PaymentResultResponse(
        String bookingId,
        String orderId,
        String status,
        String transactionId,
        String paymentMethod,
        long totalPaise,
        String message) {
}
