package com.moviebooking.config;

import io.swagger.v3.core.util.Yaml;
import io.swagger.v3.oas.models.OpenAPI;
import java.io.IOException;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.*;
import org.springframework.core.io.ClassPathResource;

@Configuration
public class SwaggerConfig {
    @Bean
    OpenApiCustomizer implementedContract() throws IOException {
        try (var stream = new ClassPathResource("openapi.yml").getInputStream()) {
            OpenAPI contract = Yaml.mapper().readValue(stream, OpenAPI.class);
            var tags = java.util.Set.of("Authentication", "Cities", "Movies", "Shows", "Seats");
            contract.getPaths().values().removeIf(path -> path.readOperations().stream()
                    .noneMatch(op -> op.getTags().stream().anyMatch(tags::contains)));
            contract.getTags().removeIf(tag -> !tags.contains(tag.getName()));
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
