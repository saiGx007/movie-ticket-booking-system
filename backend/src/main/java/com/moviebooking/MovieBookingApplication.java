package com.moviebooking;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import java.time.Clock;

@SpringBootApplication
public class MovieBookingApplication {
    @Bean
    Clock systemClock() {
        return Clock.systemUTC();
    }

    public static void main(String[] args) {
        // Keep JDBC independent of legacy Windows timezone aliases.
        java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("UTC"));
        SpringApplication.run(MovieBookingApplication.class, args);
    }
}
