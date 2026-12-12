package com.example.rental.client;

import com.example.rental.config.DownstreamConfig;
import com.example.rental.config.DownstreamProperties;
import com.example.rental.domain.DownstreamUnavailable;
import com.example.rental.domain.DownstreamRejected;

import com.sun.net.httpserver.HttpServer;

import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.web.client.RestClient;

import java.net.InetSocketAddress;
import java.net.URI;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class HttpRentalNotifierTest {

    @Test
    void timeout() throws Exception {

        check(
                204,
                1000,
                Duration.ofMillis(200),
                DownstreamUnavailable.class
        );
    }

    @Test
    void unavailable() throws Exception {

        check(
                503,
                0,
                Duration.ofSeconds(2),
                DownstreamUnavailable.class
        );
    }

    @Test
    void rateLimit() throws Exception {

        check(
                429,
                0,
                Duration.ofSeconds(2),
                DownstreamUnavailable.class
        );
    }

    @Test
    void rejected() throws Exception {

        check(
                400,
                0,
                Duration.ofSeconds(2),
                DownstreamRejected.class
        );
    }

    void check(
            int status,
            long delay,
            Duration timeout,
            Class<? extends RuntimeException> type)
            throws Exception {

        var server = HttpServer.create(
                new InetSocketAddress("127.0.0.1", 0),
                0
        );

        var count = new AtomicInteger();

        var receivedId = new AtomicReference<String>();

        server.createContext("/notifications", ex -> {

            count.incrementAndGet();

            receivedId.set(
                    ex.getRequestHeaders()
                            .getFirst("X-Correlation-Id")
            );

            try {

                Thread.sleep(delay);

                ex.sendResponseHeaders(status, -1);

            } catch (InterruptedException e) {

                Thread.currentThread().interrupt();

            } finally {

                ex.close();
            }
        });

        server.start();

        MDC.put("correlationId", "rental-4421");

        try {

            var props = new DownstreamProperties(

                    URI.create(
                            "http://127.0.0.1:"
                                    + server.getAddress().getPort()
                    ),

                    timeout
            );

            var notifier = new HttpRentalNotifier(
                    DownstreamConfig.downstream(
                            RestClient.builder(),
                            props
                    )
            );

            assertThrows(
                    type,
                    () -> notifier.notifyCustomer("RENT-001")
            );

            assertEquals(1, count.get());

            assertEquals(
                    "rental-4421",
                    receivedId.get()
            );

        } finally {

            MDC.remove("correlationId");

            server.stop(0);
        }
    }
}