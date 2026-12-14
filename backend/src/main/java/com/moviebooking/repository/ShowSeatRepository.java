package com.moviebooking.repository;

import com.moviebooking.entity.ShowSeat;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface ShowSeatRepository extends JpaRepository<ShowSeat, Long> {
    List<ShowSeat> findByShowIdOrderBySeatId(String showId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select seat from ShowSeat seat where seat.showId = :showId and seat.seatId in :seatIds order by seat.seatId")
    List<ShowSeat> lockByShowAndSeatIds(@Param("showId") String showId,
                                        @Param("seatIds") Collection<String> seatIds);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<ShowSeat> findByCurrentBookingIdOrderBySeatId(String currentBookingId);
}
