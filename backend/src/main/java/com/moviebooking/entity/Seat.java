package com.moviebooking.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "seats")
public class Seat {
    @Id
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Screen screen;
    private String label;
    private String rowName;
    private int seatNumber;
    private int blockNumber;
    private String category;
    private int pricePaise;

    protected Seat() {}

    public String getLabel() { return label; }
    public String getCategory() { return category; }
    public int getPricePaise() { return pricePaise; }
}
