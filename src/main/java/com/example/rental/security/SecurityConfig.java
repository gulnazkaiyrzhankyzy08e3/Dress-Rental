package com.example.rental.security;

import com.example.rental.handler.ApiError;
import com.example.rental.handler.CorrelationFilter;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.jwk.source.ImmutableSecret;

import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import javax.sql.DataSource;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

import org.springframework.security.authentication.*;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;

import org.springframework.security.core.userdetails.*;
import org.springframework.security.provisioning.JdbcUserDetailsManager;

import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;

import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.resource.authentication.*;

import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;

import java.nio.charset.StandardCharsets;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories
                .createDelegatingPasswordEncoder();
    }

    @Bean
    JdbcUserDetailsManager databaseUsers(
            DataSource ds
    ) {
        return new JdbcUserDetailsManager(ds);
    }

    @Bean
    @Profile("dev")
    ApplicationRunner seedUsers(
            JdbcUserDetailsManager users,
            PasswordEncoder encoder,

            @Value("${CSS_STAFF_USERNAME:}")
            String staff,

            @Value("${CSS_STAFF_PASSWORD:}")
            String sp
    ) {

        return args -> {

            if (
                    !staff.isBlank()
                            && !sp.isBlank()
                            && !users.userExists(staff)
            ) {

                users.createUser(
                        User.withUsername(staff)
                                .password(encoder.encode(sp))
                                .roles("STAFF")
                                .build()
                );
            }

        };
    }

    @Bean
    AuthenticationManager authenticationManager(
            UserDetailsService users,
            PasswordEncoder encoder
    ) {

        DaoAuthenticationProvider provider =
                new DaoAuthenticationProvider();

        provider.setUserDetailsService(users);
        provider.setPasswordEncoder(encoder);

        return new ProviderManager(provider);
    }

    @Bean
    SecretKey jwtKey(
            @Value("${app.jwt.secret}") String secret
    ) {

        byte[] bytes =
                secret.getBytes(StandardCharsets.UTF_8);

        if (bytes.length < 32) {
            throw new IllegalArgumentException(
                    "JWT secret must contain at least 32 UTF-8 bytes"
            );
        }

        return new SecretKeySpec(
                bytes,
                "HmacSHA256"
        );
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey key) {

        return new NimbusJwtEncoder(
                new ImmutableSecret<>(key)
        );
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey key) {

        NimbusJwtDecoder decoder =
                NimbusJwtDecoder.withSecretKey(key)
                        .macAlgorithm(MacAlgorithm.HS256)
                        .build();

        decoder.setJwtValidator(
                JwtValidators.createDefaultWithIssuer(
                        TokenService.ISSUER
                )
        );

        return decoder;
    }

    @Bean
    JwtAuthenticationConverter rolesFromToken() {

        JwtGrantedAuthoritiesConverter roles =
                new JwtGrantedAuthoritiesConverter();

        roles.setAuthoritiesClaimName("roles");
        roles.setAuthorityPrefix("ROLE_");

        JwtAuthenticationConverter converter =
                new JwtAuthenticationConverter();

        converter.setJwtGrantedAuthoritiesConverter(
                roles
        );

        return converter;
    }

    private static void writeError(
            HttpServletRequest request,
            HttpServletResponse response,
            ObjectMapper mapper,
            int status,
            String code,
            String message
    ) throws java.io.IOException {

        response.setStatus(status);

        response.setContentType(
                MediaType.APPLICATION_JSON_VALUE
        );

        response.setCharacterEncoding(
                StandardCharsets.UTF_8.name()
        );

        mapper.writeValue(
                response.getOutputStream(),
                new ApiError(
                        code,
                        message,
                        CorrelationFilter.correlation()
                )
        );
    }

    @Bean
    SecurityFilterChain api(
            HttpSecurity http,
            ObjectMapper mapper
    ) throws Exception {

        AuthenticationEntryPoint unauth =
                (req, res, ex) -> writeError(
                        req,
                        res,
                        mapper,
                        401,
                        "UNAUTHENTICATED",
                        "Valid token required"
                );

        AccessDeniedHandler forbidden =
                (req, res, ex) -> writeError(
                        req,
                        res,
                        mapper,
                        403,
                        "FORBIDDEN",
                        "Not allowed for your role"
                );

        return http

                .authorizeHttpRequests(r -> r

                        .requestMatchers(
                                HttpMethod.GET,
                                "/",
                                "/index.html",
                                "/style.css",
                                "/app.js",
                                "/favicon.ico",
                                "/images/**"
                        ).permitAll()

                        .dispatcherTypeMatchers(
                                DispatcherType.ERROR
                        ).permitAll()

                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/v1/auth/login",
                                "/api/v1/auth/register"
                        ).permitAll()

                        .requestMatchers(
                                HttpMethod.GET,
                                "/actuator/health",
                                "/actuator/info"
                        ).permitAll()

                        .requestMatchers(
                                "/swagger-ui.html",
                                "/swagger-ui/**",
                                "/v3/api-docs",
                                "/v3/api-docs/**"
                        ).permitAll()

                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/v1/rentals/*/complete"
                        ).hasRole("STAFF")

                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/v1/rentals/*/start"
                        ).hasRole("STAFF")

                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/v1/customer/bookings/*/return"
                        ).hasRole("CUSTOMER")

                        .requestMatchers(
                                "/api/v1/customer/**",
                                "/api/me"
                        ).hasAnyRole(
                                "CUSTOMER",
                                "STAFF"
                        )

                        .requestMatchers(
                                "/api/v1/**"
                        ).hasRole("STAFF")

                        .anyRequest().denyAll()
                )

                .csrf(c -> c.disable())

                .sessionManagement(s ->
                        s.sessionCreationPolicy(
                                SessionCreationPolicy.STATELESS
                        )
                )

                .formLogin(f -> f.disable())

                .httpBasic(b -> b.disable())

                .exceptionHandling(e -> e
                        .authenticationEntryPoint(unauth)
                        .accessDeniedHandler(forbidden)
                )

                .oauth2ResourceServer(o -> o
                        .jwt(j ->
                                j.jwtAuthenticationConverter(
                                        rolesFromToken()
                                )
                        )
                        .authenticationEntryPoint(unauth)
                        .accessDeniedHandler(forbidden)
                )

                .build();
    }
}