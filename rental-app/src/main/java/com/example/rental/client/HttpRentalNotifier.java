package com.example.rental.client;

import com.example.rental.domain.*;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientResponseException;

import java.util.Map;

@Component
public class HttpRentalNotifier implements RentalNotifier {

    private final RestClient client;

    public HttpRentalNotifier(RestClient client) {
        this.client = client;
    }

    @Override
    public void notifyCustomer(String businessKey) {

        try {
            client.post()
                    .uri("/notifications")
                    .body(Map.of(
                            "businessKey", businessKey,
                            "status", "RENTED"
                    ))
                    .retrieve()
                    .toBodilessEntity();

        } catch (ResourceAccessException ex) {

            throw new DownstreamUnavailable(
                    "downstream unavailable");

        } catch (RestClientResponseException ex) {

            int status = ex.getStatusCode().value();

            if (status == 429 || status >= 500) {
                throw new DownstreamUnavailable(
                        "downstream unavailable");
            }

            throw new DownstreamRejected(
                    "downstream rejected the request");
        }
    }
}