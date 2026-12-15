package com.moviebooking;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.moviebooking.repository.UserRepository;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.*;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(useMainMethod = SpringBootTest.UseMainMethod.ALWAYS)
@AutoConfigureMockMvc
@org.springframework.test.annotation.DirtiesContext
@Testcontainers
class AuthIntegrationTest {
    static final String ADMIN_EMAIL = "operator@example.test";
    static final String ADMIN_PASSWORD = "test-only-admin-password";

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
        registry.add("app.admin.email", () -> ADMIN_EMAIL);
        registry.add("app.admin.password", () -> ADMIN_PASSWORD);
    }

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired ObjectMapper json;
    @Autowired JwtEncoder encoder;
    @Autowired JwtDecoder decoder;

    static final String EMAIL = "sharan@example.com";
    static final String PASSWORD = "DemoOnly!482";
    static final String ME = "/api/auth/me";

    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Test
    void adminAccessRequiresConfiguredCredentials() throws Exception {
        register();
        var login = submit("login", Map.of("email", EMAIL, "password", PASSWORD))
                .andReturn().getResponse().getContentAsString();
        String token = "Bearer " + json.readTree(login).get("accessToken").asText();
        String accounts = "/api/admin/accounts";
        String history = accounts + "/other/bookings";
        for (String path : List.of(accounts, history)) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
            mvc.perform(get(path).header("Authorization", token)).andExpect(status().isForbidden());
        }
        jdbc.update("UPDATE users SET role='ADMIN' WHERE email=?", EMAIL);
        mvc.perform(get(accounts).header("Authorization", token)).andExpect(status().isForbidden());

        mvc.perform(post("/api/admin/login").contentType("application/json")
                        .content(json.writeValueAsBytes(Map.of("email", ADMIN_EMAIL, "password", "wrong"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        mvc.perform(post("/api/admin/login").contentType("application/json")
                        .content(json.writeValueAsBytes(Map.of("email", "wrong@example.test",
                                "password", ADMIN_PASSWORD))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        var adminLogin = mvc.perform(post("/api/admin/login").contentType("application/json")
                        .content(json.writeValueAsBytes(Map.of("email", ADMIN_EMAIL.toUpperCase(Locale.ROOT),
                                "password", ADMIN_PASSWORD))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(ADMIN_EMAIL))
                .andExpect(jsonPath("$.length()").value(2))
                .andReturn().getResponse().getContentAsString();
        String adminToken = json.readTree(adminLogin).get("accessToken").asText();
        assertThat(decoder.decode(adminToken).getClaimAsString("role")).isEqualTo("ADMIN");
        adminToken = "Bearer " + adminToken;
        mvc.perform(get(accounts).header("Authorization", adminToken)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].email").value(EMAIL))
                .andExpect(jsonPath("$[0].bookingCount").value(0))
                .andExpect(jsonPath("$[0].passwordHash").doesNotExist());
        mvc.perform(get(history).header("Authorization", adminToken)).andExpect(status().isOk());
        jdbc.update("UPDATE users SET role='STAFF' WHERE email=?", EMAIL);
        mvc.perform(get(accounts).header("Authorization", token)).andExpect(status().isForbidden());
    }

    @BeforeEach
    void reset() {
        users.deleteAll();
    }

    ResultActions submit(String endpoint, Map<String, String> body) throws Exception {
        return mvc.perform(post("/api/auth/" + endpoint).contentType("application/json")
                .content(json.writeValueAsBytes(body)));
    }

    ResultActions register() throws Exception {
        return submit("signup", Map.of("name", "Sharan", "email", EMAIL, "password", PASSWORD))
                .andExpect(status().isCreated());
    }

    @Test
    void registrationAndRoleProtection() throws Exception {
        submit("signup", Map.of("name", "Sharan", "email", " Sharan@Example.com ",
                "password", PASSWORD, "role", "ADMIN"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.id").isString())
                .andExpect(jsonPath("$.name").value("Sharan")).andExpect(jsonPath("$.email").value(EMAIL))
                .andExpect(jsonPath("$.length()").value(3));
        var user = users.findByEmail(EMAIL).orElseThrow();
        assertThat(user.getRole()).isEqualTo("USER");
        assertThat(user.getPasswordHash()).startsWith("$2").doesNotContain(PASSWORD);
    }

    @Test
    void duplicateEmail() throws Exception {
        register();
        submit("signup", Map.of("name","Other","email", EMAIL.toUpperCase(Locale.ROOT),"password",PASSWORD))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EMAIL_EXISTS"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"email", "name", "password"})
    void invalidSignup(String field) throws Exception {
        var form = new HashMap<>(Map.of("name","Sharan","email",EMAIL,"password",PASSWORD));
        form.put(field, field.equals("name") ? "  " : "bad");
        submit("signup", form).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT")).andExpect(jsonPath("$.message").isString());
    }

    @Test
    void loginAndReadProfile() throws Exception {
        var profile = json.readTree(register().andReturn().getResponse().getContentAsString());
        var result = submit("login", Map.of("email","SHARAN@example.com","password",PASSWORD))
                .andExpect(status().isOk()).andReturn();
        var body = json.readTree(result.getResponse().getContentAsString());
        assertThat(body.size()).isEqualTo(2);
        assertThat(body.get("user")).isEqualTo(profile);
        String token = body.get("accessToken").asText();
        assertThat(decoder.decode(token).getSubject()).isEqualTo(profile.get("id").asText());
        mvc.perform(get(ME).header("Authorization","Bearer " + token))
                .andExpect(status().isOk()).andExpect(content().json(profile.toString(), true));
    }

    @ParameterizedTest
    @ValueSource(strings = {EMAIL, "unknown@example.com"})
    void badCredentials(String email) throws Exception {
        register();
        submit("login", Map.of("email",email,"password","wrong")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
    }

    @Test
    void missingToken() throws Exception {
        mvc.perform(get(ME)).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("TOKEN_EXPIRED"));
    }

    @Test
    void invalidToken() throws Exception {
        reject("bad.token.value");
    }

    @Test
    void expiredToken() throws Exception {
        register();
        String id = users.findByEmail(EMAIL).orElseThrow().getId();
        var claims = JwtClaimsSet.builder().subject(id).issuedAt(Instant.now().minusSeconds(100))
                .expiresAt(Instant.now().minusSeconds(5)).build();
        var header = JwsHeader.with(MacAlgorithm.HS256).build();
        reject(encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue());
    }

    void reject(String token) throws Exception {
        mvc.perform(get(ME).header("Authorization","Bearer " + token))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("TOKEN_EXPIRED"))
                .andExpect(jsonPath("$.message").isString());
    }

    @Test
    void vitePreflight() throws Exception {
        mvc.perform(options(ME).header("Origin","http://localhost:5173")
                .header("Access-Control-Request-Method","GET")
                .header("Access-Control-Request-Headers","authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin","http://localhost:5173"));
    }

    @Test
    void swaggerContract() throws Exception {
        mvc.perform(get("/swagger-ui.html")).andExpect(status().is3xxRedirection());
        mvc.perform(get("/swagger-ui/index.html")).andExpect(status().isOk());
        mvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andExpect(jsonPath("$.paths.length()").value(19))
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.scheme").value("bearer"))
                .andExpect(jsonPath("$.paths['/api/auth/signup'].post.responses['201']").exists())
                .andExpect(jsonPath("$.paths['/api/auth/login'].post.responses['401']").exists())
                .andExpect(jsonPath("$.paths['/api/admin/login'].post.responses['200']").exists())
                .andExpect(jsonPath("$.paths['/api/auth/me'].get.responses['200']").exists());
    }
}
