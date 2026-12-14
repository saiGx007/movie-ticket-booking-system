package com.moviebooking.controller;

import com.moviebooking.dto.Checkout.*;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import com.moviebooking.service.TicketService;

@RestController
@RequestMapping("/api")
public class TicketController {
    private final TicketService tickets;

    public TicketController(TicketService tickets) {
        this.tickets = tickets;
    }

    @GetMapping("/bookings/{id}/qr")
    public ResponseEntity<byte[]> qr(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.IMAGE_PNG)
                .body(tickets.qr(jwt.getSubject(), id));
    }

    @GetMapping("/bookings/{id}/pdf")
    public ResponseEntity<byte[]> pdf(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"cinema-ticket.pdf\"")
                .body(tickets.pdf(jwt.getSubject(), id));
    }

    @PostMapping("/tickets/validate")
    public Validation validate(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody TicketRequest body) {
        return tickets.validate(jwt.getSubject(), body.ticketCode());
    }
}
