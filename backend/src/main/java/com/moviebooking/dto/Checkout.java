package com.moviebooking.dto;

import jakarta.validation.constraints.*;
import java.time.*;
import java.util.List;

public final class Checkout {
    private Checkout() {}

    public record HoldRequest(@NotBlank String showId, @NotEmpty List<@NotBlank String> seatIds) {}
    public record Hold(String bookingId, String showId, List<String> seatIds, String status,
                       Instant expiresAt, long subtotalPaise, long feePaise, long gstPaise, long totalPaise) {}
    public record OrderRequest(@NotBlank String bookingId) {}
    public record Order(String bookingId, String orderId, long amountPaise, String currency, String keyId) {}
    public record OrderResult(Order order, boolean created) {}
    public record Verify(@NotBlank String bookingId, @NotBlank String orderId,
                         @Pattern(regexp = "demo_(upi|debit|credit)") @NotBlank String paymentId,
                         @NotBlank @Pattern(regexp = "demo_(success|failure)") String signature) {}
    public record Confirmation(String bookingId, String status, String paymentId, long totalPaise) {}
    public record Summary(String bookingId, String showId, String title, OffsetDateTime startsAt,
                          List<String> seatIds, String status, long totalPaise) {}
    public record Detail(String bookingId, String showId, String title, String theatre, String screen,
                         OffsetDateTime startsAt, List<String> seatIds, String status, long totalPaise,
                         String emailStatus, String refundStatus) {}
    public record Cancellation(String bookingId, String status, String refundStatus) {}
    public record TicketRequest(@NotBlank String ticketCode) {}
    public record Validation(boolean valid, String bookingId, String showId, List<String> seatIds) {}
}
