package com.moviebooking.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "show_seats")
public class ShowSeat {
    @Id
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Showing show;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Seat seat;
    private String screenId;
    @Enumerated(EnumType.STRING)
    private SeatStatus status;

    protected ShowSeat() {}

    public Seat getSeat() { return seat; }
    public SeatStatus getStatus() { return status; }
}
