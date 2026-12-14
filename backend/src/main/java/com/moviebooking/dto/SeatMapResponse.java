package com.moviebooking.dto;

import java.time.Instant;
import java.util.List;

public record SeatMapResponse(
        String showId,
        String movieId,
        String title,
        String theatre,
        String screen,
        String cityId,
        Instant startsAt,
        String format,
        String lang,
        List<SeatResponse> seats) {
}
