package com.moviebooking.controller;

import com.moviebooking.dto.*;
import com.moviebooking.service.BookingService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {
    private final BookingService bookings;

    public BookingController(BookingService bookings) {
        this.bookings = bookings;
    }

    @PostMapping("/hold")
    public ResponseEntity<HoldResponse> hold(@AuthenticationPrincipal Jwt token,
                                              @Valid @RequestBody HoldRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(bookings.hold(token.getSubject(), request));
    }

    @GetMapping("/me")
    public List<BookingSummaryResponse> mine(@AuthenticationPrincipal Jwt token) {
        return bookings.myBookings(token.getSubject());
    }

    @GetMapping("/{id}")
    public BookingResponse get(@AuthenticationPrincipal Jwt token, @PathVariable String id) {
        return bookings.booking(token.getSubject(), id);
    }

    @PostMapping("/{id}/cancel")
    public CancellationResponse cancel(@AuthenticationPrincipal Jwt token, @PathVariable String id) {
        return bookings.cancel(token.getSubject(), id);
    }

    @GetMapping("/{id}/qr")
    public ResponseEntity<byte[]> qr(@AuthenticationPrincipal Jwt token, @PathVariable String id) {
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_PNG)
                .header("Content-Disposition",
                        ContentDisposition.inline().filename(fileName(id, ".png")).build().toString())
                .body(bookings.ticketQr(token.getSubject(), id));
    }

    @GetMapping("/{id}/pdf")
    public ResponseEntity<byte[]> pdf(@AuthenticationPrincipal Jwt token, @PathVariable String id) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header("Content-Disposition",
                        ContentDisposition.attachment().filename(fileName(id, ".pdf")).build().toString())
                .body(bookings.ticketPdf(token.getSubject(), id));
    }

    private static String fileName(String id, String extension) {
        String safeId = id.replaceAll("[^A-Za-z0-9._-]", "_");
        return "ticket-" + safeId + extension;
    }
}
