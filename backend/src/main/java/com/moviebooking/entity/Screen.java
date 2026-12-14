package com.moviebooking.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "screens")
public class Screen {
    @Id
    private String id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Theatre theatre;
    private String name;

    protected Screen() {}

    public String getId() { return id; }
    public Theatre getTheatre() { return theatre; }
    public String getName() { return name; }
}
