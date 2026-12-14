package com.moviebooking.service;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.Resource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@EnableScheduling
public class DemoSchedule {
    private final JdbcTemplate jdbc;
    private final String sql;

    public DemoSchedule(JdbcTemplate jdbc, @Value("classpath:demo-shows.sql") Resource script)
            throws java.io.IOException {
        this.jdbc = jdbc;
        this.sql = script.getContentAsString(StandardCharsets.UTF_8);
    }

    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(cron = "0 0 0 * * *", zone = "Asia/Kolkata")
    public void refresh() {
        // One PostgreSQL statement creates shows and their full seat maps atomically.
        jdbc.update(sql, LocalDate.now(DiscoveryService.INDIA));
    }
}
