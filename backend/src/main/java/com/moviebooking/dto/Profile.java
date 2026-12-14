package com.moviebooking.dto;

import com.moviebooking.entity.User;

public record Profile(String id, String name, String email) {
    public static Profile from(User user) {
        return new Profile(user.getId(), user.getName(), user.getEmail());
    }
}
