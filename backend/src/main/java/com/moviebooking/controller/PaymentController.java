package com.moviebooking.controller;

import com.moviebooking.dto.*;
import com.moviebooking.service.BookingService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {
    private final BookingService bookings;

    public PaymentController(BookingService bookings) {
        this.bookings = bookings;
    }

    @PostMapping("/order")
    public ResponseEntity<PaymentOrderResponse> createOrder(
            @AuthenticationPrincipal Jwt token, @Valid @RequestBody OrderRequest request) {
        PaymentOrderCreation result = bookings.createPaymentOrder(token.getSubject(), request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(result.response());
    }

    @PostMapping("/verify")
    public PaymentResultResponse verify(
            @AuthenticationPrincipal Jwt token, @Valid @RequestBody SimulatedPaymentRequest request) {
        return bookings.simulatePayment(token.getSubject(), request);
    }
}
