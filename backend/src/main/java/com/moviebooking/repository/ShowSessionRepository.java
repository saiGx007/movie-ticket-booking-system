package com.moviebooking.repository;

import com.moviebooking.entity.ShowSession;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShowSessionRepository extends JpaRepository<ShowSession, String> {
}
