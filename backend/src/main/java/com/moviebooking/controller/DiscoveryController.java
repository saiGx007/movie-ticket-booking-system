package com.moviebooking.controller;

import com.moviebooking.dto.Discovery.*;
import com.moviebooking.service.DiscoveryService;
import jakarta.validation.constraints.NotBlank;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class DiscoveryController {
    private final DiscoveryService discovery;

    public DiscoveryController(DiscoveryService discovery) {
        this.discovery = discovery;
    }

    @GetMapping("/cities")
    public List<CityView> listCities() {
        return discovery.cities();
    }

    @GetMapping("/movies")
    public List<MovieView> listMovies(@RequestParam @NotBlank String cityId) {
        return discovery.movies(cityId);
    }

    @GetMapping("/shows")
    public List<ShowView> listShows(@RequestParam @NotBlank String movieId,
                                    @RequestParam @NotBlank String cityId,
                                    @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return discovery.shows(movieId, cityId, date);
    }

    @GetMapping("/shows/{showId}/seats")
    public SeatMap getShowSeats(@PathVariable @NotBlank String showId) {
        return discovery.seatMap(showId);
    }
}
