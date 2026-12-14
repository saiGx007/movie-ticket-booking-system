package com.moviebooking.controller;

import com.moviebooking.dto.Checkout.*;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import com.moviebooking.service.PaymentService;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {
    private final PaymentService payments;

    public PaymentController(PaymentService payments) {
        this.payments = payments;
    }

    @PostMapping("/order")
    public ResponseEntity<Order> order(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody OrderRequest request) {
        var result = payments.order(jwt.getSubject(), request.bookingId());
        return ResponseEntity.status(result.created() ? 201 : 200).body(result.order());
    }

    @PostMapping("/verify")
    public Confirmation verify(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Verify request) {
        return payments.verify(jwt.getSubject(), request);
    }
}
