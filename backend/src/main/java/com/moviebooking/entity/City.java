package com.moviebooking.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "cities")
public class City {
    @Id
    private String id;
    private String name;

    protected City() {}

    public String getId() { return id; }
    public String getName() { return name; }
}
