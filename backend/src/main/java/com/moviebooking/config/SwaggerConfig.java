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
    OpenApiCustomizer authenticationContract() throws IOException {
        try (var stream = new ClassPathResource("openapi.yml").getInputStream()) {
            OpenAPI contract = Yaml.mapper().readValue(stream, OpenAPI.class);
            contract.getPaths().keySet().removeIf(path -> !path.startsWith("/api/auth/"));
            contract.getTags().removeIf(tag -> !"Authentication".equals(tag.getName()));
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
