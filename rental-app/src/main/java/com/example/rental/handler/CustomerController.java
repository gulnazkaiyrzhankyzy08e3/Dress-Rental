package com.example.rental.handler;

import com.example.rental.config.RentalService;
import com.example.rental.domain.*;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.provisioning.UserDetailsManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.dao.DuplicateKeyException;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class CustomerController {

    private final JdbcTemplate db;
    private final UserDetailsManager users;
    private final PasswordEncoder encoder;
    private final RentalService rentals;

    public CustomerController(
            JdbcTemplate db,
            UserDetailsManager users,
            PasswordEncoder encoder,
            RentalService rentals
    ) {
        this.db = db;
        this.users = users;
        this.encoder = encoder;
        this.rentals = rentals;
    }

    // ==========================================
    // CUSTOMER REGISTRATION
    // ==========================================

    public record Registration(

            @NotBlank
            @Email
            @Size(max = 100)
            String email,

            @NotBlank
            @Size(max = 100)
            String fullName,

            @NotBlank
            @Size(max = 30)
            String phone,

            @NotBlank
            @Size(min = 8, max = 64)
            String password

    ) {}

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, String> register(
            @Valid @RequestBody Registration r
    ) {

        String username = r.email()
                .trim()
                .toLowerCase(Locale.ROOT);

        if (r.password()
                .getBytes(StandardCharsets.UTF_8)
                .length > 72) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Password is too long"
            );
        }

        if (users.userExists(username)) {

            throw new DuplicateRental(
                    "Email already registered"
            );
        }

        try {

            users.createUser(
                    User.withUsername(username)
                            .password(
                                    encoder.encode(r.password())
                            )
                            .roles("CUSTOMER")
                            .build()
            );

            db.update(
                    """
                    insert into customer_profile
                    values (?, ?, ?)
                    """,
                    username,
                    r.fullName().trim(),
                    r.phone().trim()
            );

        } catch (DuplicateKeyException ex) {

            throw new DuplicateRental(
                    "Email already registered"
            );
        }

        return Map.of(
                "username", username,
                "role", "CUSTOMER",
                "message", "Registration successful"
        );
    }

    // ==========================================
    // BOOKING REQUEST
    // ==========================================

    public record Booking(

            @Min(1)
            int dressId,

            @NotBlank
            @Pattern(regexp = "XS|S|M|L|XL")
            String size,

            @NotNull
            LocalDate pickup,

            @NotNull
            LocalDate due,

            @Email
            @Size(max = 100)
            String customerEmail

    ) {}

    // ==========================================
    // DYNAMIC DRESS CATALOG
    // ==========================================

    private record DressInfo(
            int id,
            String name,
            String sizes
    ) {}

    private DressInfo findActiveDress(int dressId) {

        List<DressInfo> result = db.query(
                """
                select id, name, sizes
                from dress
                where id = ?
                and active = true
                for update
                """,

                (rs, rowNum) -> new DressInfo(
                        rs.getInt("id"),
                        rs.getString("name"),
                        rs.getString("sizes")
                ),

                dressId
        );

        if (result.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Dress not found or unavailable"
            );
        }

        return result.getFirst();
    }

    // ==========================================
    // ROLE CHECK
    // ==========================================

    private boolean hasRole(
            Authentication authentication,
            String role
    ) {

        return authentication != null
                && authentication.getAuthorities()
                .stream()
                .anyMatch(authority ->
                        authority.getAuthority()
                                .equals("ROLE_" + role)
                );
    }

    private void requireBookingRole(
            Authentication authentication
    ) {

        if (!hasRole(authentication, "CUSTOMER")
                && !hasRole(authentication, "STAFF")) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only customers and staff can book dresses"
            );
        }
    }

    // ==========================================
    // CREATE BOOKING
    // CUSTOMER AND STAFF
    // ==========================================

    @PostMapping("/customer/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public RentalResponse book(
            @Valid @RequestBody Booking b,
            Authentication authentication
    ) {

        requireBookingRole(authentication);

        // Validate rental dates

        if (b.pickup().isBefore(LocalDate.now())
                || b.due().isBefore(b.pickup())) {

            throw new InvalidRentalTransition(
                    "Invalid rental dates"
            );
        }

        // Identify reservation owner

        boolean staff = hasRole(
                authentication,
                "STAFF"
        );

        String owner = authentication.getName();

        // Staff creates a reservation
        // on behalf of a customer

        if (staff) {

            if (b.customerEmail() == null
                    || b.customerEmail().isBlank()) {

                throw new InvalidRentalTransition(
                        "Customer email is required"
                );
            }

            owner = b.customerEmail()
                    .trim()
                    .toLowerCase(Locale.ROOT);

            Integer exists = db.queryForObject(
                    """
                    select count(*)
                    from users u
                    join authorities a
                    on a.username = u.username
                    where u.username = ?
                    and u.enabled = true
                    and a.authority = 'ROLE_CUSTOMER'
                    """,
                    Integer.class,
                    owner
            );

            if (exists == null || exists == 0) {

                throw new InvalidRentalTransition(
                        "Customer account not found"
                );
            }
        }

        // Prevent simultaneous conflicting bookings

        db.query(
                "select pg_advisory_xact_lock(?)",
                rs -> {},
                b.dressId()
        );

        // Load the dress from PostgreSQL

        DressInfo dress = findActiveDress(
                b.dressId()
        );

        // Validate selected size

        List<String> availableSizes =
                Arrays.asList(
                        dress.sizes()
                                .trim()
                                .split("\\s+")
                );

        if (!availableSizes.contains(b.size())) {

            throw new InvalidRentalTransition(
                    "Selected size is not available"
            );
        }

        // Check overlapping reservations

        Integer count = db.queryForObject(
                """
                select count(*)
                from customer_booking c
                join rental r
                on r.id = c.rental_id
                where c.dress_id = ?
                and r.status <> 'RETURNED'
                and c.pickup <= ?
                and c.due >= ?
                """,
                Integer.class,
                dress.id(),
                b.due(),
                b.pickup()
        );

        if (count != null && count > 0) {

            throw new DuplicateRental(
                    "Dress unavailable for these dates"
            );
        }

        // Create rental with BOOKED status

        var rental = rentals.createRental(

                "WEB-" + UUID.randomUUID(),

                dress.name()
                        + " | "
                        + b.size()
        );

        // Save customer reservation

        db.update(
                """
                insert into customer_booking
                (
                    rental_id,
                    username,
                    dress_id,
                    size,
                    pickup,
                    due
                )
                values (?, ?, ?, ?, ?, ?)
                """,

                rental.id(),
                owner,
                dress.id(),
                b.size(),
                b.pickup(),
                b.due()
        );

        return RentalResponse.from(rental);
    }

    // ==========================================
    // GET RESERVATIONS
    // ==========================================

    @GetMapping("/customer/bookings")
    public List<Map<String, Object>> list(
            Authentication authentication
    ) {

        requireBookingRole(authentication);

        boolean staff = hasRole(
                authentication,
                "STAFF"
        );

        String sql = """
                select
                    r.id,
                    r.title,
                    r.status,
                    c.username,
                    c.dress_id,
                    c.size,
                    c.pickup,
                    c.due,
                    c.return_requested,
                    d.name as dress_name,
                    d.image as dress_image,
                    d.color as dress_color
                from customer_booking c
                join rental r
                    on r.id = c.rental_id
                left join dress d
                    on d.id = c.dress_id
                """;

        // STAFF sees all reservations

        if (staff) {

            return db.queryForList(
                    sql + """
                         order by c.pickup desc, r.id
                         """
            );
        }

        // CUSTOMER sees only their own reservations

        return db.queryForList(

                sql + """
                      where c.username = ?
                      order by c.pickup desc, r.id
                      """,

                authentication.getName()
        );
    }

    // ==========================================
    // CUSTOMER RETURN REQUEST
    // ==========================================

    @PostMapping("/customer/bookings/{id}/return")
    @Transactional
    public Map<String, String> requestReturn(
            @PathVariable UUID id,
            Authentication authentication
    ) {

        if (!hasRole(authentication, "CUSTOMER")) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only customers can request a return"
            );
        }

        int updated = db.update(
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
                authentication.getName()
        );

        if (updated == 0) {

            throw new InvalidRentalTransition(
                    "No active rental owned by you"
            );
        }

        return Map.of(
                "message", "Return requested",
                "status", "RENTED"
        );
    }
}