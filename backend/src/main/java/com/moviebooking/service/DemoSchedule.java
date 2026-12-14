package com.moviebooking.service;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.ApplicationArguments;
import org.springframework.core.io.Resource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@EnableScheduling
public class DemoSchedule implements ApplicationRunner {
    private final JdbcTemplate jdbc;
    private final String sql;

    public DemoSchedule(JdbcTemplate jdbc, @Value("classpath:demo-shows.sql") Resource script)
            throws java.io.IOException {
        this.jdbc = jdbc;
        this.sql = script.getContentAsString(StandardCharsets.UTF_8);
    }

    @Override
    public void run(ApplicationArguments args) {
        refresh();
    }

    @Scheduled(cron = "0 0 0 * * *", zone = "Asia/Kolkata")
    public void refresh() {
        // One PostgreSQL statement creates shows and their full seat maps atomically.
        jdbc.update(sql, LocalDate.now(DiscoveryService.INDIA));
    }
}
