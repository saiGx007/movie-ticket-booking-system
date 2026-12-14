package com.moviebooking.dto;

import com.moviebooking.entity.SeatStatus;
import java.time.OffsetDateTime;
import java.util.List;

public final class Discovery {
    private Discovery() {}

    public record CityView(String cityId, String name) {}

    public record MovieView(String movieId, String title, String cert, String lang,
                            String[] genres, String poster, String likes) {}

    public record ShowView(String showId, String movieId, String cityId, String theatreId,
                           String theatre, String area, String screen, OffsetDateTime startsAt,
                           String format, String lang) {}

    public record SeatView(String seatId, String category, int pricePaise, SeatStatus status) {}

    public record SeatMap(String showId, String movieId, String title, String theatre, String screen,
                          String cityId, OffsetDateTime startsAt, String format, String lang,
                          List<SeatView> seats) {}
}
