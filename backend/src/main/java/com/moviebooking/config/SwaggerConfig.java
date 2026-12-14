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

            var order = contract.getPaths().get("/api/payments/order").getPost();
            order.setDescription("Demo only. No money moves. Repeating an order returns 200.");
            for (String status : java.util.List.of("200", "201")) {
                order.getResponses().get(status).getContent().get("application/json").setExample(
                        java.util.Map.of("bookingId","B101","orderId","order_demo_101","amountPaise",81400,
                                "currency","INR","keyId","demo_only"));
            }
            var verify = contract.getPaths().get("/api/payments/verify").getPost();
            verify.setSummary("Simulate a payment");
            verify.setDescription("Demo only. paymentId selects demo_upi, demo_debit or demo_credit. "
                    + "signature selects demo_success or demo_failure. The server issues the transaction ID.");
            verify.getRequestBody().getContent().get("application/json").setExample(java.util.Map.of(
                    "bookingId","B101","orderId","order_demo_101","paymentId","demo_upi","signature","demo_success"));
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
