package com.moviebooking.dto;

import jakarta.validation.constraints.NotBlank;

public record OrderRequest(@NotBlank String bookingId) {
}
