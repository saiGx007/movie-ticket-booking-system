package com.moviebooking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "shows")
public class ShowSession {
    @Id
    private String id;
    @Column(name = "movie_id")
    private String movieId;
    @Column(name = "city_id")
    private String cityId;
    @Column(name = "theatre_id")
    private String theatreId;
    private String title;
    private String theatre;
    private String area;
    private String screen;
    @Column(name = "starts_at")
    private Instant startsAt;
    private String format;
    private String lang;

    protected ShowSession() {}

    public String getId() { return id; }
    public String getMovieId() { return movieId; }
    public String getCityId() { return cityId; }
    public String getTheatreId() { return theatreId; }
    public String getTitle() { return title; }
    public String getTheatre() { return theatre; }
    public String getArea() { return area; }
    public String getScreen() { return screen; }
    public Instant getStartsAt() { return startsAt; }
    public String getFormat() { return format; }
    public String getLang() { return lang; }
}
