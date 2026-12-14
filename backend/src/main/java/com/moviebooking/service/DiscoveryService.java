package com.moviebooking.service;

import com.moviebooking.dto.Discovery.*;
import com.moviebooking.entity.*;
import com.moviebooking.exception.ShowNotFoundException;
import com.moviebooking.repository.*;
import java.time.*;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class DiscoveryService {
    static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");
    private final CityRepository cities;
    private final MovieRepository movies;
    private final ShowingRepository shows;
    private final ShowSeatRepository seats;

    private final String posterBase;

    public DiscoveryService(CityRepository cities, MovieRepository movies,
                            ShowingRepository shows, ShowSeatRepository seats,
                            @Value("${app.poster-base}") String posterBase) {
        this.posterBase = posterBase.replaceFirst("/+$", "");
        this.cities = cities;
        this.movies = movies;
        this.shows = shows;
        this.seats = seats;
    }

    public List<CityView> cities() {
        return cities.findAllByOrderById().stream()
                .map(c -> new CityView(c.getId(), c.getName())).toList();
    }

    public List<MovieView> movies(String cityId) {
        return movies.upcoming(cityId, Instant.now()).stream()
                .map(m -> new MovieView(m.getId(), m.getTitle(), m.getCert(), m.getLang(),
                        m.getGenres(), poster(m), m.getLikes())).toList();
    }

    private String poster(Movie movie) {
        String path = movie.getPoster();
        return path != null && path.startsWith("/posters/") ? posterBase + path : path;
    }

    public List<ShowView> shows(String movieId, String cityId, LocalDate date) {
        Instant start = date.atStartOfDay(INDIA).toInstant();
        Instant end = date.plusDays(1).atStartOfDay(INDIA).toInstant();
        return shows.onDate(movieId, cityId, start, end).stream().map(this::summary).toList();
    }

    private ShowView summary(Showing show) {
        Screen screen = show.getScreen();
        Theatre theatre = screen.getTheatre();
        return new ShowView(show.getId(), show.getMovie().getId(), theatre.getCity().getId(),
                theatre.getId(), theatre.getName(), theatre.getArea(), screen.getName(),
                show.getStartsAt().atZone(INDIA).toOffsetDateTime(), show.getFormat(), show.getLang());
    }

    public SeatMap seatMap(String showId) {
        Showing show = shows.findById(showId).orElseThrow(ShowNotFoundException::new);
        ShowView info = summary(show);
        List<SeatView> map = seats.forShow(showId).stream().map(row -> {
            Seat seat = row.getSeat();
            return new SeatView(seat.getLabel(), seat.getCategory(), seat.getPricePaise(), row.getStatus());
        }).toList();
        return new SeatMap(showId, info.movieId(), show.getMovie().getTitle(), info.theatre(),
                info.screen(), info.cityId(), info.startsAt(), info.format(), info.lang(), map);
    }
}
