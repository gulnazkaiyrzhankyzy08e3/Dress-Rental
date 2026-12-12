package com.example.rental.handler;

import com.example.rental.config.Application;

import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

import org.springframework.security.core.authority.SimpleGrantedAuthority;

import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = Application.class)
@AutoConfigureMockMvc
class CorrelationMvcTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    ObjectMapper mapper;

    @Test
    void unauthorizedKeepsCorrelationId() throws Exception {

        mvc.perform(
                        get("/api/me")
                                .header(
                                        "X-Correlation-Id",
                                        "rental-4421"
                                )
                )

                .andExpect(status().isUnauthorized())

                .andExpect(
                        header().string(
                                "X-Correlation-Id",
                                "rental-4421"
                        )
                )

                .andExpect(
                        jsonPath("$.correlationId")
                                .value("rental-4421")
                );
    }

    @Test
    void forbiddenKeepsCorrelationId() throws Exception {

        mvc.perform(

                        post(
                                "/api/v1/rentals/"
                                        + UUID.randomUUID()
                                        + "/complete"
                        )

                                .with(
                                        jwt().authorities(
                                                new SimpleGrantedAuthority(
                                                        "ROLE_STAFF"
                                                )
                                        )
                                )

                                .header(
                                        "X-Correlation-Id",
                                        "rental-4421"
                                )
                )

                .andExpect(status().isForbidden())

                .andExpect(
                        header().string(
                                "X-Correlation-Id",
                                "rental-4421"
                        )
                )

                .andExpect(
                        jsonPath("$.correlationId")
                                .value("rental-4421")
                );
    }

    @Test
    void missingHeaderGetsSameUuid() throws Exception {

        var result = mvc.perform(
                        get("/api/me")
                )

                .andExpect(status().isUnauthorized())

                .andReturn();

        String id = result.getResponse()
                .getHeader("X-Correlation-Id");

        assertNotNull(id);

        assertDoesNotThrow(
                () -> UUID.fromString(id)
        );

        var body = mapper.readTree(
                result.getResponse().getContentAsString()
        );

        assertEquals(
                id,
                body.get("correlationId").asText()
        );
    }

    @Test
    void longHeaderIsReplaced() throws Exception {

        var result = mvc.perform(

                        get("/api/me")

                                .header(
                                        "X-Correlation-Id",
                                        "a".repeat(65)
                                )
                )

                .andExpect(status().isUnauthorized())

                .andReturn();

        String id = result.getResponse()
                .getHeader("X-Correlation-Id");

        assertNotNull(id);

        assertDoesNotThrow(
                () -> UUID.fromString(id)
        );

        var body = mapper.readTree(
                result.getResponse().getContentAsString()
        );

        assertEquals(
                id,
                body.get("correlationId").asText()
        );
    }
}