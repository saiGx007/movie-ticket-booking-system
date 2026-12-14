package com.moviebooking.dto;

import com.moviebooking.entity.DemoOutcome;
import com.moviebooking.entity.PaymentMethod;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record SimulatedPaymentRequest(
        @NotBlank String bookingId,
        @NotBlank String orderId,
        @NotNull PaymentMethod paymentMethod,
        @NotNull DemoOutcome outcome) {
}
