package com.example.rental.security;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

public class TokenServiceTest {

    @Test
    void tokenContainsCorrectSubjectRolesAndExpiration() {

        SecretKey key = new SecretKeySpec(
                "test-only-secret-key-1234567890123456"
                        .getBytes(StandardCharsets.UTF_8),
                "HmacSHA256"
        );

        JwtEncoder encoder = new NimbusJwtEncoder(
                new ImmutableSecret<>(key)
        );

        NimbusJwtDecoder decoder = NimbusJwtDecoder
                .withSecretKey(key)
                .macAlgorithm(MacAlgorithm.HS256)
                .build();

        decoder.setJwtValidator(
                JwtValidators.createDefaultWithIssuer(
                        TokenService.ISSUER
                )
        );

        TokenService tokenService = new TokenService(encoder);

        var authentication =
                new UsernamePasswordAuthenticationToken(
                        "staff",
                        null,
                        List.of(
                                new SimpleGrantedAuthority("ROLE_STAFF")
                        )
                );

        String token = tokenService.issue(authentication);

        assertNotNull(token);

        Jwt jwt = decoder.decode(token);

        assertEquals("staff", jwt.getSubject());

        assertEquals(
                List.of("STAFF"),
                jwt.getClaimAsStringList("roles")
        );

        assertNotNull(jwt.getExpiresAt());
        assertNotNull(jwt.getIssuedAt());

        assertEquals(
                900L,
                Duration.between(
                        jwt.getIssuedAt(),
                        jwt.getExpiresAt()
                ).getSeconds()
        );
    }
}