package com.moviebooking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.io.Serializable;
import java.util.Objects;

@Embeddable
public class BookingSeatId implements Serializable {
    @Column(name = "booking_id")
    private String bookingId;
    @Column(name = "seat_id")
    private String seatId;

    protected BookingSeatId() {}

    public BookingSeatId(String bookingId, String seatId) {
        this.bookingId = bookingId;
        this.seatId = seatId;
    }

    public String getBookingId() { return bookingId; }
    public String getSeatId() { return seatId; }

    @Override
    public boolean equals(Object other) {
        if (this == other) return true;
        if (!(other instanceof BookingSeatId that)) return false;
        return Objects.equals(bookingId, that.bookingId) && Objects.equals(seatId, that.seatId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(bookingId, seatId);
    }
}
