package com.moviebooking.dto;

import java.util.List;

public record TicketValidationResponse(boolean valid, String bookingId, String showId, List<String> seatIds) {
}
