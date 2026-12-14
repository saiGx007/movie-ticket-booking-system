package com.moviebooking.repository;

import com.moviebooking.entity.Showing;
import java.time.Instant;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.Repository;

public interface ShowingRepository extends Repository<Showing, String> {
    @EntityGraph(attributePaths = {"movie", "screen.theatre.city"})
    Optional<Showing> findById(String id);

    @EntityGraph(attributePaths = {"movie", "screen.theatre.city"})
    @Query("""
            select s from Showing s where s.movie.id = :movieId
              and s.screen.theatre.city.id = :cityId
              and s.startsAt > current_timestamp
              and s.startsAt >= :start and s.startsAt < :end
            order by s.startsAt, s.id
            """)
    List<Showing> onDate(String movieId, String cityId, Instant start, Instant end);
}
