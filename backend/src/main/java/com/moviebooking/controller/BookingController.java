package com.moviebooking.controller;

import com.moviebooking.dto.Checkout.*;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import com.moviebooking.service.BookingService;
import com.moviebooking.service.SeatHoldService;
import java.util.List;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {
    private final SeatHoldService holds;
    private final BookingService bookings;

    public BookingController(SeatHoldService holds, BookingService bookings) {
        this.holds = holds;
        this.bookings = bookings;
    }

    @PostMapping("/hold")
    @ResponseStatus(HttpStatus.CREATED)
    public Hold hold(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody HoldRequest body) {
        return holds.hold(jwt.getSubject(), body);
    }

    @GetMapping("/me")
    public List<Summary> history(@AuthenticationPrincipal Jwt jwt) {
        return bookings.history(jwt.getSubject());
    }

    @GetMapping("/{id}")
    public Detail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return bookings.detail(jwt.getSubject(), id);
    }

    @PostMapping("/{id}/cancel")
    public Cancellation cancel(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return bookings.cancel(jwt.getSubject(), id);
    }
}
