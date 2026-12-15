package com.moviebooking;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.moviebooking.service.DemoSchedule;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(useMainMethod = SpringBootTest.UseMainMethod.ALWAYS)
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext
@Testcontainers
class DiscoveryIntegrationTest {
    @Container
    static PostgreSQLContainer<?> db = new PostgreSQLContainer<>("postgres:17");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", db::getJdbcUrl);
        registry.add("spring.datasource.username", db::getUsername);
        registry.add("spring.datasource.password", db::getPassword);
        byte[] key = new byte[32];
        new java.security.SecureRandom().nextBytes(key);
        registry.add("app.jwt-secret", () -> Base64.getEncoder().encodeToString(key));
        registry.add("app.admin.email", () -> "operator@example.test");
        registry.add("app.admin.password", () -> "test-only-admin-password");
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired jakarta.persistence.EntityManager entityManager;
    @Autowired DemoSchedule schedule;

    private final LocalDate tomorrow = LocalDate.now(ZoneId.of("Asia/Kolkata")).plusDays(1);

    private JsonNode read(String url) throws Exception {
        var response = mvc.perform(get(url)).andExpect(status().isOk()).andReturn().getResponse();
        return json.readTree(response.getContentAsByteArray());
    }

    private JsonNode shows(String city, String movie, LocalDate date) throws Exception {
        return read("/api/shows?cityId=" + city + "&movieId=" + movie + "&date=" + date);
    }

    private String testShow(int slot) {
        return "S-" + tomorrow.toString().replace("-", "") + "-aur-lp-1-" + slot;
    }

    private JsonNode seatMap(int slot) throws Exception {
        return read("/api/shows/" + testShow(slot) + "/seats");
    }

    @Test
    void cityCatalogueAndRegionalMovies() throws Exception {
        assertThat(read("/api/cities").findValuesAsText("name")).containsExactlyInAnyOrder(
                "Mumbai", "Hyderabad", "Bengaluru", "Chennai", "Delhi", "Pune", "Kolkata");
        JsonNode movies = read("/api/movies?cityId=C1");
        assertThat(movies.size()).isGreaterThanOrEqualTo(15);
        assertThat(movies.findValuesAsText("movieId")).doesNotHaveDuplicates().contains("M4");
        assertThat(read("/api/movies?cityId=C2").findValuesAsText("movieId")).contains("M1").doesNotContain("M4");
        assertThat(read("/api/movies?cityId=unknown").size()).isZero();
        mvc.perform(get("/api/movies?cityId=C1"))
                .andExpect(jsonPath("$[?(@.movieId == 'M1')].poster").value("./assets/movie-poster.avif"))
                .andExpect(jsonPath("$[?(@.movieId == 'M1')].genres[0]").value("Action"));
    }

    @Test
    void showsRespectAllFiltersAndIndiaDates() throws Exception {
        for (int i = 1; i <= 7; i++) {
            String city = "C" + i;
            LocalDate day = tomorrow.plusDays(i - 1);
            JsonNode results = shows(city, "M1", day);
            assertThat(new HashSet<>(results.findValuesAsText("theatreId"))).hasSizeGreaterThanOrEqualTo(2);
            for (JsonNode show : results) {
                assertThat(show.get("cityId").asText()).isEqualTo(city);
                assertThat(show.get("movieId").asText()).isEqualTo("M1");
                assertThat(show.get("startsAt").asText()).startsWith(day.toString()).endsWith("+05:30");
                assertThat(show.size()).isEqualTo(10);
            }
        }
        assertThat(shows("C1", "M2", tomorrow).findValuesAsText("movieId")).containsOnly("M2");
        assertThat(shows("C2", "M4", tomorrow).size()).isZero();
        assertThat(shows("C1", "unknown", tomorrow).size()).isZero();
        assertThat(shows("C1", "M1", tomorrow.plusMonths(1)).size()).isZero();
    }

    @Test
    void fullMapMatchesThreeJsLayoutAndPrices() throws Exception {
        JsonNode map = seatMap(4);
        assertThat(map.get("showId").asText()).isEqualTo(testShow(4));
        assertThat(map.get("title").asText()).isEqualTo("Avengers: Doomsday");
        assertThat(map.get("startsAt").asText()).isEqualTo(tomorrow + "T20:30:00+05:30");
        JsonNode seats = map.get("seats");
        assertThat(seats.size()).isEqualTo(158);
        int index = 0;
        for (char row : "ABCDEFGHJ".toCharArray()) {
            for (int n = 1; n <= (row == 'J' ? 14 : 18); n++) {
                JsonNode seat = seats.get(index++);
                assertThat(seat.get("seatId").asText()).isEqualTo("" + row + n);
                assertThat(seat.get("category").asText()).isEqualTo(row <= 'C' ? "classic" : row == 'J' ? "recliner" : "prime");
                assertThat(seat.get("pricePaise").intValue()).isEqualTo(row <= 'C' ? 24000 : row == 'J' ? 65000 : 38000);
                assertThat(seat.get("status").asText()).isIn("AVAILABLE", "HELD", "BOOKED");
            }
        }
        assertThat(jdbc.queryForList("""
                select count(*) from seats where screen_id='aur-lp-1' and row_name in ('A','J')
                group by row_name, block_number order by row_name, block_number
                """, Integer.class)).containsExactly(4, 10, 4, 3, 8, 3);
    }

    @Test
    @Transactional
    void refreshingDoesNotDuplicateOrResetIndependentShowSeats() throws Exception {
        int count = jdbc.queryForObject("select count(*) from shows", Integer.class);
        assertThat(seatMap(4).at("/seats/98/status").asText()).isEqualTo("AVAILABLE");
        assertThat(seatMap(4).at("/seats/99/status").asText()).isEqualTo("AVAILABLE");
        for (String state : List.of("HELD", "BOOKED")) {
            assertThat(jdbc.update("""
                    update show_seats ss set status = ? from seats s
                    where ss.seat_id = s.id and ss.show_id = ? and s.label = 'F9'
                    """, state, testShow(4))).isOne();
            schedule.refresh();
            // JDBC bypassed Hibernate. Simulate a new HTTP request's persistence context.
            entityManager.clear();
            assertThat(seatMap(4).at("/seats/98/status").asText()).isEqualTo(state);
            assertThat(seatMap(1).at("/seats/98/status").asText()).isEqualTo("AVAILABLE");
        }
        assertThat(jdbc.queryForObject("select count(*) from shows", Integer.class)).isEqualTo(count);
        assertThat(jdbc.queryForObject("select count(*) from show_seats", Integer.class)).isEqualTo(count * 158);
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/movies", "/api/movies?cityId=", "/api/shows?cityId=C1&movieId=M1",
            "/api/shows?movieId=M1&cityId=C1&date=2026-02-30", "/api/shows?date=2026-12-20&cityId=C1"})
    void invalidFilters(String url) throws Exception {
        mvc.perform(get(url)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT")).andExpect(jsonPath("$.message").isString());
    }

    @Test
    void hyderabadCatalogueAndPosters() throws Exception {
        assertThat(read("/api/cities").findValuesAsText("name")).containsOnlyOnce("Hyderabad");
        var movies = read("/api/movies?cityId=C2");
        assertThat(movies.findValuesAsText("title")).doesNotHaveDuplicates().contains(
                "Vrushakarma",
                "Idupu Kayitham",
                "Alias Rukmini",
                "AOT - Aakasamlo Oka Tara",
                "Ramayana",
                "ENE Repeat",
                "Bhootham Praytham",
                "Mr Bhaarath",
                "Oo Torture Prema",
                "RRR",
                "Pushpa 2: The Rule",
                "Kalki 2898 AD",
                "Salaar: Part 1",
                "Devara: Part 1",
                "Baahubali: The Beginning",
                "Baahubali 2: The Conclusion",
                "HIT: The Third Case",
                "Sankranthiki Vasthunam",
                "Game Changer",
                "OG",
                "Mirai");
        int posters = 0;
        for (var film : movies) {
            String id = film.get("movieId").asText();
            if (!id.matches("M(1[6-9]|2[0-9]|3[0-6])")) continue;
            assertThat(film.get("lang").asText()).isEqualTo("Telugu");
            String path = "/posters/" + id + ".svg";
            assertThat(film.get("poster").asText()).isEqualTo("http://localhost:8080" + path);
            String svg = mvc.perform(get(path).header("Origin", "http://localhost:5173"))
                    .andExpect(status().isOk()).andExpect(content().contentTypeCompatibleWith("image/svg+xml"))
                    .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
                    .andReturn().getResponse().getContentAsString();
            assertThat(svg).contains(film.get("title").asText(), film.at("/genres/0").asText());
            posters++;
            var sessions = shows("C2", id, tomorrow);
            assertThat(new HashSet<>(sessions.findValuesAsText("theatreId"))).hasSizeGreaterThanOrEqualTo(2);
            assertThat(sessions.findValuesAsText("lang")).containsOnly("Telugu");
            assertThat(shows("C1", id, tomorrow).size()).isZero();
        }
        assertThat(posters).isEqualTo(21);
        assertThat(shows("C2", "M16", tomorrow.minusDays(2)).size()).isZero();
    }

    @Test
    void hyderabadWindowAndLayout() throws Exception {
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM (
                  SELECT sc.id FROM screens sc JOIN theatres t ON t.id=sc.theatre_id
                  LEFT JOIN seats s ON s.screen_id=sc.id WHERE city_id='C2'
                  GROUP BY sc.id HAVING count(*)<>158
                ) bad
                """, Integer.class)).isZero();
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM (
                  SELECT starts_at, runtime_minutes,
                         lead(starts_at) OVER (PARTITION BY screen_id ORDER BY starts_at) AS next_show
                  FROM shows JOIN hyderabad_programme ON hyderabad_programme.movie_id=shows.movie_id
                ) slots WHERE next_show < starts_at + (runtime_minutes + 30) * interval '1 minute'
                """, Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM theatres WHERE city_id='C2'", Integer.class))
                .isGreaterThanOrEqualTo(12);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM hyderabad_programme WHERE series='SPECIAL'", Integer.class))
                .isEqualTo(12);
        var first = shows("C2", "M16", tomorrow).get(0);
        var seats = read("/api/shows/" + first.get("showId").asText() + "/seats").get("seats");
        assertThat(seats.size()).isEqualTo(158);
        assertThat(seats.get(98).get("seatId").asText()).isEqualTo("F9");
        assertThat(seats.get(98).get("pricePaise").asInt()).isEqualTo(38000);
        System.out.println("Discovery snapshot " + jdbc.queryForMap("""
                SELECT (SELECT count(*) FROM cities) cities, (SELECT count(*) FROM movies) movies,
                       (SELECT count(*) FROM movies WHERE lang='Telugu') telugu,
                       (SELECT count(*) FROM theatres WHERE city_id='C2') hyd_theatres,
                       count(*) FILTER (WHERE sh.starts_at>now()) upcoming,
                       count(*) FILTER (WHERE sh.starts_at>now() AND t.city_id='C2') hyd_upcoming,
                       now() AT TIME ZONE 'Asia/Kolkata' ist
                FROM shows sh JOIN screens sc ON sc.id=sh.screen_id JOIN theatres t ON t.id=sc.theatre_id
                """));
    }

    @Test
    void unknownShow() throws Exception {
        mvc.perform(get("/api/shows/unknown/seats")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SHOW_NOT_FOUND")).andExpect(jsonPath("$.message").isString());
    }

    @Test
    void swaggerListsTheFourPublicOperations() throws Exception {
        JsonNode paths = read("/v3/api-docs").get("paths");
        for (String path : List.of("/api/cities", "/api/movies", "/api/shows", "/api/shows/{showId}/seats")) {
            JsonNode operation = paths.get(path).get("get");
            assertThat(operation.get("security").isEmpty()).isTrue();
            assertThat(operation.at("/responses/200/content/application~1json/schema").isObject()).isTrue();
        }
    }
}
