package com.moviebooking.repository;

import com.moviebooking.entity.Booking;
import com.moviebooking.entity.BookingStatus;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface BookingRepository extends JpaRepository<Booking, String> {
    List<Booking> findByUserIdOrderByCreatedAtDesc(String userId);

    Optional<Booking> findByIdAndUserId(String id, String userId);

    Optional<Booking> findByTicketCode(String ticketCode);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select booking from Booking booking where booking.id = :id")
    Optional<Booking> lockById(@Param("id") String id);

    @Query("select booking from Booking booking where booking.showId = :showId and booking.status = :status and booking.expiresAt <= :now order by booking.expiresAt")
    List<Booking> findExpired(@Param("showId") String showId,
                              @Param("status") BookingStatus status,
                              @Param("now") Instant now);
}
