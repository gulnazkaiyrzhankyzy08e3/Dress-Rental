package com.example.rental.config;

import com.example.rental.domain.*;
import com.example.rental.persistence.*;

import jakarta.transaction.Transactional;

import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.UUID;

@Service
public class RentalService {

    private static final Logger log =
            LoggerFactory.getLogger(RentalService.class);

    private final RentalJpa rentals;

    private final RentalNotifier notifier;

    private final RentalPolicy policy = new RentalPolicy(
            List.of(
                    new TransitionRule(),
                    new StopFactorRule()
            )
    );

    public RentalService(
            RentalJpa rentals,
            RentalNotifier notifier) {

        this.rentals = rentals;
        this.notifier = notifier;
    }

    @Transactional
    public RentalView createRental(String key, String title) {

        if (rentals.count(key) > 0) {
            throw new DuplicateRental(key);
        }

        var row = RentalMapper.toEntity(
                UUID.randomUUID(),
                key,
                new RentalStatus.Booked(),
                title
        );

        rentals.insert(row);
        rentals.flush();

        return view(row);
    }

    @Transactional
    public void createTwoRentals(String key, String title) {

        createRental(key, title);
        createRental(key, title);
    }

    @Transactional
    public RentalView require(UUID id) {

        return view(
                rentals.findById(id)
                        .orElseThrow(MissingRental::new)
        );
    }

    @Transactional
    @PreAuthorize("hasAnyRole('STAFF', 'MANAGER')")
    public RentalView start(UUID id) {

        var row = rentals.findByIdForUpdate(id)
                .orElseThrow(MissingRental::new);

        if ("RENTED".equals(row.getStatus())) {
            return view(row);
        }

        RentalStatus current = switch (row.getStatus()) {

            case "BOOKED" -> new RentalStatus.Booked();

            case "RENTED" -> new RentalStatus.Rented();

            case "RETURNED" -> new RentalStatus.Returned();

            default -> throw new IllegalStateException(
                    "Unknown rental status"
            );
        };

        try {

            policy.move(
                    current,
                    new RentalStatus.Rented()
            );

        } catch (IllegalStateException e) {

            throw new InvalidRentalTransition(
                    e.getMessage()
            );
        }

        row.setStatus("RENTED");

        String key = row.getBusinessKey();

        TransactionSynchronizationManager
                .registerSynchronization(
                        new TransactionSynchronization() {

                            @Override
                            public void afterCommit() {

                                try {

                                    notifier.notifyCustomer(key);

                                } catch (DownstreamUnavailable |
                                         DownstreamRejected e) {

                                    log.info(
                                            "downstream notification failed: {}",
                                            e.getClass().getSimpleName()
                                    );
                                }
                            }
                        });

        return view(row);
    }

    @Transactional
    @PreAuthorize("hasRole('MANAGER')")
    public RentalView complete(UUID id, String actor) {

        var row = rentals.findByIdForUpdate(id)
                .orElseThrow(MissingRental::new);

        RentalStatus current = switch (row.getStatus()) {

            case "BOOKED" -> new RentalStatus.Booked();

            case "RENTED" -> new RentalStatus.Rented();

            case "RETURNED" -> new RentalStatus.Returned();

            default -> throw new IllegalStateException(
                    "Unknown rental status"
            );
        };

        try {

            policy.move(
                    current,
                    new RentalStatus.Returned()
            );

        } catch (IllegalStateException e) {

            throw new InvalidRentalTransition(
                    e.getMessage()
            );
        }

        row.setStatus("RETURNED");

        log.info("Rental {} completed", id);

        return view(row);
    }

    private RentalView view(RentalEntity row) {

        return new RentalView(
                row.getId(),
                row.getBusinessKey(),
                row.getStatus(),
                row.getTitle()
        );
    }
}