package com.moviebooking.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

public record HoldRequest(
        @NotBlank String showId,
        @NotEmpty @Size(max = 8) List<@NotBlank String> seatIds) {
}
