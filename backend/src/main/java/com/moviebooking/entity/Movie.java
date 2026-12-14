package com.moviebooking.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "movies")
public class Movie {
    @Id
    private String id;
    private String title;
    private String cert;
    private String lang;
    private String[] genres;
    private String poster;
    private String likes;

    protected Movie() {}

    public String getId() { return id; }
    public String getTitle() { return title; }
    public String getCert() { return cert; }
    public String getLang() { return lang; }
    public String[] getGenres() { return genres; }
    public String getPoster() { return poster; }
    public String getLikes() { return likes; }
}
