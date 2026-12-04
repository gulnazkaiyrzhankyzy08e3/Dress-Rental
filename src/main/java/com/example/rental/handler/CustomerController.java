package com.example.rental.handler;

import com.example.rental.config.RentalService;
import com.example.rental.domain.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.provisioning.JdbcUserDetailsManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class CustomerController {

    private final JdbcTemplate db;
    private final JdbcUserDetailsManager users;
    private final PasswordEncoder encoder;
    private final RentalService rentals;

    public CustomerController(
            JdbcTemplate db,
            JdbcUserDetailsManager users,
            PasswordEncoder encoder,
            RentalService rentals
    ) {
        this.db = db;
        this.users = users;
        this.encoder = encoder;
        this.rentals = rentals;
    }

    public record Registration(
            @NotBlank @Email @Size(max = 100)
            String email,

            @NotBlank @Size(max = 100)
            String fullName,

            @NotBlank @Size(max = 30)
            String phone,

            @NotBlank @Size(min = 8, max = 64)
            String password
    ) {}

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, String> register(
            @Valid @RequestBody Registration r
    ) {

        String name = r.email()
                .trim()
                .toLowerCase(Locale.ROOT);

        if (users.userExists(name)) {
            throw new DuplicateRental(
                    "Email already registered"
            );
        }

        try {
            users.createUser(
                    User.withUsername(name)
                            .password(
                                    encoder.encode(r.password())
                            )
                            .roles("CUSTOMER")
                            .build()
            );
        } catch (
                org.springframework.dao.DuplicateKeyException e
        ) {
            throw new DuplicateRental(
                    "Email already registered"
            );
        }

        db.update(
                "insert into customer_profile values (?,?,?)",
                name,
                r.fullName(),
                r.phone()
        );

        return Map.of("username", name);
    }

    public record Booking(
            @Min(1) @Max(15) int dressId,
            @NotBlank String size,
            @NotNull LocalDate pickup,
            @NotNull LocalDate due,
            @Email @Size(max = 100) String customerEmail
    ) {}

    private static final String[] NAMES = {
            "Rose Enchantée",
            "Midnight Cinderella",
            "Golden Belle",
            "Lavender Dream",
            "Pearl Swan",
            "Ruby Romance",
            "Garden Fairy",
            "Blush Vow",
            "Moonlight Muse",
            "Emerald Queen",
            "Peach Aurora",
            "Silver Stardust",
            "Ivory Duchess",
            "Black Velvet",
            "Floral Fantasy"
    };

    private static final String[] SIZES = {
            "XS S M",
            "S M L",
            "XS S M",
            "S M L",
            "XS S M L",
            "S M",
            "XS S M",
            "S M L",
            "XS M L",
            "S M L",
            "XS S M",
            "S M L",
            "XS S M L",
            "S M L",
            "XS S M"
    };

    @PostMapping("/customer/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public RentalResponse book(
            @Valid @RequestBody Booking b,
            Authentication a
    ) {

        if (
                b.pickup().isBefore(LocalDate.now())
                        || b.due().isBefore(b.pickup())
                        || !Arrays.asList(
                        SIZES[b.dressId() - 1].split(" ")
                ).contains(b.size())
        ) {
            throw new InvalidRentalTransition(
                    "Invalid dates or size"
            );
        }

        boolean staff = a.getAuthorities().stream()
                .anyMatch(x -> x.getAuthority().equals("ROLE_STAFF"));
        String owner = a.getName();
        if (staff) {
            if (b.customerEmail() == null || b.customerEmail().isBlank()) {
                throw new InvalidRentalTransition("Customer email is required");
            }
            owner = b.customerEmail().trim().toLowerCase(Locale.ROOT);
            Integer exists = db.queryForObject("""
           select count(*) from users u join authorities a on a.username=u.username
           where u.username=? and u.enabled=true and a.authority='ROLE_CUSTOMER'
           """, Integer.class, owner);
            if (exists == null || exists == 0) {
                throw new InvalidRentalTransition("Customer account not found");
            }
        }

        db.query(
                "select pg_advisory_xact_lock(?)",
                rs -> {},
                b.dressId()
        );

        Integer count = db.queryForObject(
                """
                select count(*)
                from customer_booking c
                join rental r on r.id = c.rental_id
                where c.dress_id = ?
                and r.status <> 'RETURNED'
                and c.pickup <= ?
                and c.due >= ?
                """,
                Integer.class,
                b.dressId(),
                b.due(),
                b.pickup()
        );

        if (count != null && count > 0) {
            throw new DuplicateRental(
                    "Dress unavailable for these dates"
            );
        }

        var r = rentals.createRental(
                "WEB-" + UUID.randomUUID(),
                NAMES[b.dressId() - 1]
                        + " | " + b.size()
        );

        db.update(
                """
                insert into customer_booking
                (rental_id, username, dress_id,
                size, pickup, due)
                values (?,?,?,?,?,?)
                """,
                r.id(),
                owner,
                b.dressId(),
                b.size(),
                b.pickup(),
                b.due()
        );

        return RentalResponse.from(r);
    }

    @GetMapping("/customer/bookings")
    public List<Map<String, Object>> list(
            Authentication a
    ) {

        boolean staff = a.getAuthorities()
                .stream()
                .anyMatch(x ->
                        x.getAuthority().equals("ROLE_STAFF")
                );

        String sql = """
                select r.id, r.title, r.status,
                c.username, c.pickup, c.due,
                c.return_requested
                from customer_booking c
                join rental r on r.id = c.rental_id
                """;

        return staff
                ? db.queryForList(
                sql + " order by c.pickup desc"
        )
                : db.queryForList(
                sql + """
                         where c.username = ?
                         order by c.pickup desc
                        """,
                a.getName()
        );
    }

    @PostMapping("/customer/bookings/{id}/return")
    @Transactional
    public Map<String, String> requestReturn(
            @PathVariable UUID id,
            Authentication a
    ) {

        int n = db.update(
                """
                update customer_booking c
                set return_requested = true
                from rental r
                where c.rental_id = r.id
                and c.rental_id = ?
                and c.username = ?
                and r.status = 'RENTED'
                """,
                id,
                a.getName()
        );

        if (n == 0) {
            throw new InvalidRentalTransition(
                    "No active rental owned by you"
            );
        }

        return Map.of(
                "message",
                "Return requested"
        );
    }
}