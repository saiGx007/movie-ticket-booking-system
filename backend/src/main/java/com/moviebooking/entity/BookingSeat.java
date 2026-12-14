package com.moviebooking.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "booking_seats")
public class BookingSeat {
    @EmbeddedId
    private BookingSeatId id;
    @Column(nullable = false)
    private String category;
    @Column(name = "price_paise", nullable = false)
    private long pricePaise;

    protected BookingSeat() {}

    public BookingSeat(String bookingId, String seatId, String category, long pricePaise) {
        this.id = new BookingSeatId(bookingId, seatId);
        this.category = category;
        this.pricePaise = pricePaise;
    }

    public BookingSeatId getId() { return id; }
    public String getCategory() { return category; }
    public long getPricePaise() { return pricePaise; }
}
