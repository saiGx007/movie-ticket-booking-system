package com.moviebooking.repository;

import com.moviebooking.entity.ShowSeat;
import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface ShowSeatRepository extends Repository<ShowSeat, Long> {
    @Query("""
            select ss from ShowSeat ss join fetch ss.seat seat
            where ss.show.id = :showId order by seat.rowName, seat.seatNumber
            """)
    List<ShowSeat> forShow(String showId);
}
