package com.moviebooking;

import com.moviebooking.repository.*;
import com.moviebooking.service.DiscoveryService;
import java.time.*;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.*;

class DiscoveryServiceTest {
    @Test
    void indiaDayStartsOnPreviousUtcDateAndExcludesNextMidnight() {
        ShowingRepository shows = mock(ShowingRepository.class);
        DiscoveryService service = new DiscoveryService(mock(CityRepository.class),
                mock(MovieRepository.class), shows, mock(ShowSeatRepository.class), "http://localhost:8080");

        service.shows("M1", "C1", LocalDate.of(2027, 1, 1));

        verify(shows).onDate("M1", "C1", Instant.parse("2026-12-31T18:30:00Z"),
                Instant.parse("2027-01-01T18:30:00Z"));
    }
}
