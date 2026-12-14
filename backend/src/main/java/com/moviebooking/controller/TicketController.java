package com.moviebooking.controller;

import com.moviebooking.dto.*;
import com.moviebooking.service.BookingService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/tickets")
public class TicketController {
    private final BookingService bookings;

    public TicketController(BookingService bookings) {
        this.bookings = bookings;
    }

    @PostMapping("/validate")
    public TicketValidationResponse validate(@AuthenticationPrincipal Jwt token,
                                              @Valid @RequestBody TicketValidationRequest request) {
        return bookings.validateTicket(token.getSubject(), request.ticketCode());
    }
}
