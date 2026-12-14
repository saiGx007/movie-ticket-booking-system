package com.moviebooking.entity;

public record Payment(String bookingId, String orderId, String keyId, long amount, String paymentId) {}
