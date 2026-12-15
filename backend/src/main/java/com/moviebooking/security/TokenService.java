package com.moviebooking.security;

import java.time.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;

@Service
public class TokenService {
    private final JwtEncoder encoder;
    private final Duration lifetime;

    public TokenService(JwtEncoder encoder, @Value("${app.token-ttl}") Duration lifetime) {
        this.encoder = encoder;
        this.lifetime = lifetime;
    }

    public String issue(String userId) {
        return issue(userId, false);
    }

    public String issueAdmin(String email) {
        return issue(email, true);
    }

    private String issue(String subject, boolean admin) {
        Instant now = Instant.now();
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder().subject(subject)
                .issuedAt(now).expiresAt(now.plus(lifetime));
        if (admin) claims.claim("role", "ADMIN");
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims.build())).getTokenValue();
    }
}
