package com.moviebooking.dto;

import java.util.List;

public record PaymentOrderResponse(
        String bookingId,
        String orderId,
        long amountPaise,
        String currency,
        boolean demoMode,
        List<String> methods) {
}
