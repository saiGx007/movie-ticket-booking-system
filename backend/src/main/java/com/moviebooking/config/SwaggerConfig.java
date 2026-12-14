package com.moviebooking.config;

import io.swagger.v3.core.util.Yaml;
import io.swagger.v3.oas.models.OpenAPI;
import java.io.IOException;
import java.util.Set;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.*;
import org.springframework.core.io.ClassPathResource;

@Configuration
public class SwaggerConfig {
    private static final Set<String> IMPLEMENTED_PATHS = Set.of(
            "/api/auth/signup",
            "/api/auth/login",
            "/api/auth/me",
            "/api/shows/{showId}/seats",
            "/api/bookings/hold",
            "/api/bookings/me",
            "/api/bookings/{id}",
            "/api/bookings/{id}/qr",
            "/api/bookings/{id}/pdf",
            "/api/bookings/{id}/cancel",
            "/api/payments/order",
            "/api/payments/verify",
            "/api/tickets/validate");

    @Bean
    OpenApiCustomizer authenticationContract() throws IOException {
        try (var stream = new ClassPathResource("openapi.yml").getInputStream()) {
            OpenAPI contract = Yaml.mapper().readValue(stream, OpenAPI.class);
            contract.getPaths().keySet().removeIf(path -> !IMPLEMENTED_PATHS.contains(path));
            contract.getTags().removeIf(tag -> !Set.of("Authentication", "Seats", "Bookings", "Payments", "Tickets")
                    .contains(tag.getName()));
            return api -> {
                api.setInfo(contract.getInfo());
                api.setTags(contract.getTags());
                api.setSecurity(contract.getSecurity());
                api.setComponents(contract.getComponents());
                api.setPaths(contract.getPaths());
            };
        }
    }
}
