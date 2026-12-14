package com.example.rental.handler;

import org.junit.jupiter.api.Test;

import java.util.UUID; 

import static org.junit.jupiter.api.Assertions.*;

class CorrelationFilterTest {

    @Test
    void validIdIsPreserved() {

        assertEquals(
                "rental-4421",
                CorrelationFilter.clean("rental-4421")
        );
    }

    @Test
    void missingIdBecomesUuid() {

        String id = CorrelationFilter.clean(null);

        assertDoesNotThrow(
                () -> UUID.fromString(id)
        );
    }

    @Test
    void blankIdBecomesUuid() {

        String id = CorrelationFilter.clean(" ");

        assertDoesNotThrow(
                () -> UUID.fromString(id)
        );
    }

    @Test
    void longIdBecomesUuid() {

        String id = CorrelationFilter.clean(
                "a".repeat(65)
        );

        assertDoesNotThrow(
                () -> UUID.fromString(id)
        );
    }

    @Test
    void whitespaceIdBecomesUuid() {

        String id = CorrelationFilter.clean(
                "rental 4421"
        );

        assertDoesNotThrow(
                () -> UUID.fromString(id)
        );
    }
}
