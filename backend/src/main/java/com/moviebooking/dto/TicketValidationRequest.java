package com.moviebooking.dto;

import jakarta.validation.constraints.NotBlank;

public record TicketValidationRequest(@NotBlank String ticketCode) {
}
