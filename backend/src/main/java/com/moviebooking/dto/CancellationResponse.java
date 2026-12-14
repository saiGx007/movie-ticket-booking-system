package com.moviebooking.dto;

public record CancellationResponse(String bookingId, String status, String refundStatus, String refundId) {
}
