package com.moviebooking.repository;

import com.moviebooking.entity.BookingSeat;
import com.moviebooking.entity.BookingSeatId;
import java.util.List;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface BookingSeatRepository extends JpaRepository<BookingSeat, BookingSeatId> {
    @Query("select seat.id.seatId from BookingSeat seat where seat.id.bookingId = :bookingId order by seat.id.seatId")
    List<String> findSeatIds(@Param("bookingId") String bookingId);
}
