package com.moviebooking.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "theatres")
public class Theatre {
    @Id
    private String id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private City city;
    private String name;
    private String area;

    protected Theatre() {}

    public String getId() { return id; }
    public City getCity() { return city; }
    public String getName() { return name; }
    public String getArea() { return area; }
}
