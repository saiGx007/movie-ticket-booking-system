package com.moviebooking.repository;

import com.moviebooking.entity.Movie;
import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface MovieRepository extends Repository<Movie, String> {
    java.util.Optional<Movie> findById(String id);

    @Query("""
            select m from Movie m where exists (
                select s.id from Showing s where s.movie = m
                  and s.screen.theatre.city.id = :cityId and s.startsAt >= :now
            ) order by m.title
            """)
    List<Movie> upcoming(String cityId, Instant now);
}
