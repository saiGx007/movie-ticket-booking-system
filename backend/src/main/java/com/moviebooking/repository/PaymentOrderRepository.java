package com.moviebooking.repository;

import com.moviebooking.entity.PaymentOrder;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface PaymentOrderRepository extends JpaRepository<PaymentOrder, String> {
    List<PaymentOrder> findByBookingIdOrderByCreatedAtDesc(String bookingId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select payment from PaymentOrder payment where payment.id = :id and payment.bookingId = :bookingId")
    Optional<PaymentOrder> lockByIdAndBookingId(@Param("id") String id,
                                                 @Param("bookingId") String bookingId);
}
