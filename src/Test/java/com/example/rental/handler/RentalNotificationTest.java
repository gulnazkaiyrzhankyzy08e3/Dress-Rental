package com.example.rental.handler;

import com.example.rental.config.Application;
import com.example.rental.config.RentalService;
import com.example.rental.domain.*;

import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;

import org.springframework.test.web.servlet.MockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.UUID;

import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = Application.class)
@AutoConfigureMockMvc
class RentalNotificationTest {

    @Autowired
    RentalService service;

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @MockBean
    RentalNotifier notifier;

    @Test
    void unavailableKeepsRental() throws Exception {

        check(
                new DownstreamUnavailable("503")
        );
    }

    @Test
    void rejectedKeepsRental() throws Exception {

        check(
                new DownstreamRejected("400")
        );
    }

    void check(RuntimeException error) throws Exception {

        String key = UUID.randomUUID().toString();

        var row = service.createRental(
                key,
                "Test dress"
        );

        try {

            doThrow(error)
                    .when(notifier)
                    .notifyCustomer(key);

            for (int i = 0; i < 2; i++) {

                mvc.perform(

                                post(
                                        "/api/v1/rentals/"
                                                + row.id()
                                                + "/start"
                                )

                                        .header(
                                                "X-Correlation-Id",
                                                "rental-4421"
                                        )

                                        .with(
                                                jwt().authorities(
                                                        new SimpleGrantedAuthority(
                                                                "ROLE_STAFF"
                                                        )
                                                )
                                        )
                        )

                        .andExpect(status().isOk())

                        .andExpect(
                                jsonPath("$.status")
                                        .value("RENTED")
                        )

                        .andExpect(
                                header().string(
                                        "X-Correlation-Id",
                                        "rental-4421"
                                )
                        );
            }

            assertEquals(
                    "RENTED",

                    jdbc.queryForObject(
                            "select status from rental where id = ?",
                            String.class,
                            row.id()
                    )
            );

            verify(notifier, times(1))
                    .notifyCustomer(key);

        } finally {

            jdbc.update(
                    "delete from rental where id = ?",
                    row.id()
            );
        }
    }
}