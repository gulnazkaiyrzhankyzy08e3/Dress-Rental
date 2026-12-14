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
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;

import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;

import org.springframework.security.core.userdetails.UserDetailsService;

import org.springframework.security.provisioning.UserDetailsManager;
import org.springframework.security.provisioning.JdbcUserDetailsManager;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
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

    // ==========================================
    // 1. PASSWORD ENCODER
    // ==========================================

    @Bean
    PasswordEncoder passwordEncoder() {

        DelegatingPasswordEncoder encoder =
                (DelegatingPasswordEncoder)
                        PasswordEncoderFactories
                                .createDelegatingPasswordEncoder();

        encoder.setDefaultPasswordEncoderForMatches(
                new BCryptPasswordEncoder()
        );

        return encoder;
    }

    // ==========================================
    // 2. POSTGRESQL USERS
    // ==========================================

    @Bean
    UserDetailsManager databaseUsers(
            DataSource dataSource
    ) {

        return new JdbcUserDetailsManager(
                dataSource
        );
    }

    // ==========================================
    // 3. AUTHENTICATION MANAGER
    // ==========================================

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

    // ==========================================
    // 4. JWT SECRET KEY
    // ==========================================

    @Bean
    SecretKey jwtKey(
            @Value("${app.jwt.secret}")
            String secret
    ) {

        byte[] bytes =
                secret.getBytes(
                        StandardCharsets.UTF_8
                );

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

    // ==========================================
    // 5. JWT ENCODER
    // ==========================================

    @Bean
    JwtEncoder jwtEncoder(
            SecretKey key
    ) {

        return new NimbusJwtEncoder(
                new ImmutableSecret<>(key)
        );
    }

    // ==========================================
    // 6. JWT DECODER
    // ==========================================

    @Bean
    JwtDecoder jwtDecoder(
            SecretKey key
    ) {

        NimbusJwtDecoder decoder =
                NimbusJwtDecoder
                        .withSecretKey(key)
                        .macAlgorithm(
                                MacAlgorithm.HS256
                        )
                        .build();

        decoder.setJwtValidator(
                JwtValidators
                        .createDefaultWithIssuer(
                                TokenService.ISSUER
                        )
        );

        return decoder;
    }

    // ==========================================
    // 7. JWT ROLE CONVERTER
    // ==========================================

    @Bean
    JwtAuthenticationConverter rolesFromToken() {

        JwtGrantedAuthoritiesConverter roles =
                new JwtGrantedAuthoritiesConverter();

        roles.setAuthoritiesClaimName(
                "roles"
        );

        roles.setAuthorityPrefix(
                "ROLE_"
        );

        JwtAuthenticationConverter converter =
                new JwtAuthenticationConverter();

        converter.setJwtGrantedAuthoritiesConverter(
                roles
        );

        return converter;
    }

    // ==========================================
    // 8. JSON ERROR RESPONSE
    // ==========================================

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

    // ==========================================
    // 9. SECURITY FILTER CHAIN
    // ==========================================

    @Bean
    SecurityFilterChain api(

            HttpSecurity http,

            ObjectMapper mapper,

            JwtAuthenticationConverter converter

    ) throws Exception {

        // 401 UNAUTHENTICATED

        AuthenticationEntryPoint unauthenticated =
                (request, response, exception) ->

                        writeError(

                                request,

                                response,

                                mapper,

                                401,

                                "UNAUTHENTICATED",

                                "Valid JWT token required"
                        );

        // 403 FORBIDDEN

        AccessDeniedHandler forbidden =
                (request, response, exception) ->

                        writeError(

                                request,

                                response,

                                mapper,

                                403,

                                "FORBIDDEN",

                                "Not allowed for your role"
                        );

        return http

                .authorizeHttpRequests(auth -> auth

                        // ==========================
                        // PUBLIC HTML PAGES
                        // ==========================

                        .requestMatchers(

                                HttpMethod.GET,

                                "/",

                                "/index.html",

                                "/collection.html",

                                "/login.html",

                                "/register.html",

                                "/customer.html",

                                "/staff.html",

                                "/admin.html",

                                "/style.css",

                                "/app.js",

                                "/favicon.ico",

                                "/images/**",

                                "/fonts/**"

                        ).permitAll()

                        // ERROR DISPATCH

                        .dispatcherTypeMatchers(

                                DispatcherType.ERROR

                        ).permitAll()

                        // ==========================
                        // LOGIN AND REGISTER
                        // ==========================

                        .requestMatchers(

                                HttpMethod.POST,

                                "/api/v1/auth/login",

                                "/api/v1/auth/register"

                        ).permitAll()

                        // ==========================
                        // PUBLIC DRESS COLLECTION
                        // ==========================

                        .requestMatchers(

                                HttpMethod.GET,

                                "/api/v1/dresses",

                                "/api/v1/dresses/*/reviews"

                        ).permitAll()

                        // ==========================
                        // USER PROFILE
                        // ==========================

                        .requestMatchers(

                                HttpMethod.GET,

                                "/api/me"

                        ).hasAnyRole(

                                "CUSTOMER",

                                "STAFF",

                                "ADMIN"
                        )

                        // ==========================
                        // ADMIN — DRESS MANAGEMENT
                        // ==========================

                        .requestMatchers(

                                "/api/v1/admin/**"

                        ).hasRole("ADMIN")

                        // ==========================
                        // CUSTOMER — FAVORITES
                        // ==========================

                        .requestMatchers(

                                "/api/v1/favorites",

                                "/api/v1/favorites/**"

                        ).hasRole("CUSTOMER")

                        // ==========================
                        // CUSTOMER — REVIEWS
                        // ==========================

                        .requestMatchers(

                                HttpMethod.POST,

                                "/api/v1/dresses/*/reviews"

                        ).hasRole("CUSTOMER")

                        // ==========================
                        // CUSTOMER — RETURN REQUEST
                        // ==========================

                        .requestMatchers(

                                HttpMethod.POST,

                                "/api/v1/customer/bookings/*/return"

                        ).hasRole("CUSTOMER")

                        // ==========================
                        // CUSTOMER AND STAFF
                        // CREATE BOOKING
                        // ==========================

                        .requestMatchers(

                                HttpMethod.POST,

                                "/api/v1/customer/bookings"

                        ).hasAnyRole(

                                "CUSTOMER",

                                "STAFF"
                        )

                        // ==========================
                        // CUSTOMER AND STAFF
                        // VIEW BOOKINGS
                        // ==========================

                        .requestMatchers(

                                HttpMethod.GET,

                                "/api/v1/customer/bookings"

                        ).hasAnyRole(

                                "CUSTOMER",

                                "STAFF"
                        )

                        // ==========================
                        // STAFF — START RENTAL
                        // ==========================

                        .requestMatchers(

                                HttpMethod.POST,

                                "/api/v1/rentals/*/start"

                        ).hasRole("STAFF")

                        // ==========================
                        // STAFF — COMPLETE RENTAL
                        // ==========================

                        .requestMatchers(

                                HttpMethod.POST,

                                "/api/v1/rentals/*/complete"

                        ).hasRole("STAFF")

                        // ==========================
                        // STAFF — RENTAL API
                        // ==========================

                        .requestMatchers(

                                "/api/v1/rentals",

                                "/api/v1/rentals/**"

                        ).hasRole("STAFF")

                        // ==========================
                        // ACTUATOR
                        // ==========================

                        .requestMatchers(

                                HttpMethod.GET,

                                "/actuator/health",

                                "/actuator/info"

                        ).permitAll()

                        // ==========================
                        // SWAGGER
                        // ==========================

                        .requestMatchers(

                                "/swagger-ui.html",

                                "/swagger-ui/**",

                                "/v3/api-docs",

                                "/v3/api-docs/**"

                        ).permitAll()

                        // ==========================
                        // DENY OTHER REQUESTS
                        // ==========================

                        .anyRequest().denyAll()
                )

                // ==============================
                // STATELESS JWT SECURITY
                // ==============================

                .csrf(csrf -> csrf.disable())

                .sessionManagement(session ->

                        session.sessionCreationPolicy(

                                SessionCreationPolicy.STATELESS
                        )
                )

                .formLogin(form -> form.disable())

                .httpBasic(basic -> basic.disable())

                .logout(logout -> logout.disable())

                // ==============================
                // ERROR HANDLING
                // ==============================

                .exceptionHandling(errors -> errors

                        .authenticationEntryPoint(
                                unauthenticated
                        )

                        .accessDeniedHandler(
                                forbidden
                        )
                )

                // ==============================
                // JWT RESOURCE SERVER
                // ==============================

                .oauth2ResourceServer(oauth -> oauth

                        .jwt(jwt -> jwt

                                .jwtAuthenticationConverter(
                                        converter
                                )
                        )

                        .authenticationEntryPoint(
                                unauthenticated
                        )

                        .accessDeniedHandler(
                                forbidden
                        )
                )

                .build();
    }
}