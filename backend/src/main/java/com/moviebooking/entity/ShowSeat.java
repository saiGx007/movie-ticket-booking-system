package com.moviebooking.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "show_seats", uniqueConstraints = @UniqueConstraint(columnNames = {"show_id", "seat_id"}))
public class ShowSeat {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "show_id", nullable = false)
    private String showId;
    @Column(name = "seat_id", nullable = false)
    private String seatId;
    @Column(nullable = false)
    private String category;
    @Column(name = "price_paise", nullable = false)
    private long pricePaise;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private SeatStatus status;
    @Column(name = "current_booking_id")
    private String currentBookingId;

    protected ShowSeat() {}

    public String getShowId() { return showId; }
    public String getSeatId() { return seatId; }
    public String getCategory() { return category; }
    public long getPricePaise() { return pricePaise; }
    public SeatStatus getStatus() { return status; }
    public String getCurrentBookingId() { return currentBookingId; }
    public void assign(String bookingId) { status = SeatStatus.HELD; currentBookingId = bookingId; }
    public void book(String bookingId) { status = SeatStatus.BOOKED; currentBookingId = bookingId; }
    public void release(String bookingId) {
        if (bookingId.equals(currentBookingId)) {
            status = SeatStatus.AVAILABLE;
            currentBookingId = null;
        }
    }
}
