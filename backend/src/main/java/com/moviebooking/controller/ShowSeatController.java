package com.moviebooking.controller;

import com.moviebooking.dto.SeatMapResponse;
import com.moviebooking.service.BookingService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/shows")
public class ShowSeatController {
    private final BookingService bookings;

    public ShowSeatController(BookingService bookings) {
        this.bookings = bookings;
    }

    @GetMapping("/{showId}/seats")
    public SeatMapResponse seats(@PathVariable String showId) {
        return bookings.seatMap(showId);
    }
}
