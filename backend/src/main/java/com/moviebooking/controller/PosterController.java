package com.moviebooking.controller;

import com.moviebooking.entity.Movie;
import com.moviebooking.repository.MovieRepository;
import java.time.Duration;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.HtmlUtils;

@RestController
public class PosterController {
    private final MovieRepository movies;

    public PosterController(MovieRepository movies) {
        this.movies = movies;
    }

    @GetMapping(value = "/posters/{id}.svg", produces = "image/svg+xml")
    public ResponseEntity<String> poster(@PathVariable String id) {
        return movies.findById(id)
                .filter(m -> ("/posters/" + id + ".svg").equals(m.getPoster()))
                .map(m -> ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePublic())
                        .header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
                        .body(render(m)))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    // Original vector artwork. Each title has a stable palette, horizon and film-frame motif.
    private String render(Movie movie) {
        int seed = Math.floorMod(movie.getTitle().hashCode(), 360);
        String accent = "hsl(" + seed + ",92%,73%)";
        String sky = "hsl(" + ((seed + 42) % 360) + ",68%,37%)";
        String ink = "hsl(" + ((seed + 200) % 360) + ",55%,10%)";
        String title = movie.getTitle();
        int split = 0;
        if (title.length() > 15) {
            for (int i = 1; i < title.length(); i++) {
                if (title.charAt(i) == ' ' && Math.abs(i - title.length()/2) < Math.abs(split - title.length()/2)) {
                    split = i;
                }
            }
        }
        String first = title.substring(0, split);
        String second = title.substring(split).strip();
        int size = Math.min(76, 750 / Math.max(first.length(), second.length()));
        StringBuilder arcs = new StringBuilder();
        for (int i = 0; i < 12; i++) {
            arcs.append("<ellipse cx='300' cy='290' rx='252' ry='").append(50 + i * 13)
                    .append("' transform='rotate(").append(seed % 100 - 50 + i * 3)
                    .append(" 300 290)'/>");
        }
        return """
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" width="600" height="900">
                  <title>%s</title>
                  <defs>
                    <linearGradient id="sky" x2="0" y2="1">
                      <stop stop-color="%s"/><stop offset=".65" stop-color="%s"/>
                    </linearGradient>
                    <pattern id="lines" width="6" height="12" patternUnits="userSpaceOnUse">
                      <rect width="6" height="8" fill="%s"/>
                    </pattern>
                  </defs>
                  <rect width="600" height="900" fill="url(#sky)"/>
                  <circle cx="300" cy="290" r="%d" fill="url(#lines)"/>
                  <g fill="none" stroke="white" stroke-opacity=".5" stroke-width="1.8">%s</g>
                  <path d="M0 540 L160 355 L280 485 L435 310 L600 495 V900 H0Z" fill="%s"/>
                  <path d="M0 560 L210 440 L365 530 L600 395 V900 H0Z" fill="url(#sky)" opacity=".48"/>
                  <g fill="white" font-family="Arial,sans-serif">
                    <text x="44" y="63" letter-spacing="4" font-size="18">HYDERABAD   /   TELUGU</text>
                    <text x="555" y="63" text-anchor="end" font-size="19">%s</text>
                    <g font-weight="900" font-size="%d">
                      <text x="40" y="619">%s</text>
                      <text x="40" y="700">%s</text>
                    </g>
                    <path d="M44 752 H556" stroke="%s" stroke-width="4"/>
                    <text x="44" y="804" font-size="21">%s</text>
                    <text x="44" y="856" letter-spacing="3" font-size="15" fill="%s">DEMO SCREENING</text>
                  </g>
                </svg>
                """.formatted(HtmlUtils.htmlEscape(title), sky, ink, accent, 115 + seed % 75, arcs, ink,
                HtmlUtils.htmlEscape(movie.getCert()), size, HtmlUtils.htmlEscape(first), HtmlUtils.htmlEscape(second),
                accent, HtmlUtils.htmlEscape(String.join(" / ", movie.getGenres())), accent);
    }
}
