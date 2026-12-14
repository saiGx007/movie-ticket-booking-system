package com.moviebooking.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "shows")
public class Showing {
    @Id
    private String id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Screen screen;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Movie movie;
    private Instant startsAt;
    private String format;
    private String lang;

    protected Showing() {}

    public String getId() { return id; }
    public Screen getScreen() { return screen; }
    public Movie getMovie() { return movie; }
    public Instant getStartsAt() { return startsAt; }
    public String getFormat() { return format; }
    public String getLang() { return lang; }
}
