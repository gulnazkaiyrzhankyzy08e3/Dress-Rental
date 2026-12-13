package com.example.rental.handler;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class DressController {

    private final JdbcTemplate db;

    public DressController(JdbcTemplate db) {
        this.db = db;
    }

    public record DressRequest(
            @NotBlank @Size(max = 150) String name,
            @NotBlank @Size(max = 50) String category,
            @NotBlank @Size(max = 50) String color,
            @Min(1) int price,
            @NotBlank
            @Pattern(regexp = "(XS|S|M|L|XL)( (XS|S|M|L|XL))*")
            String sizes,
            @NotBlank
            @Pattern(regexp = "/images/[a-zA-Z0-9._-]+")
            String image,
            @NotNull @Size(max = 2000) String description
    ) {}

    @GetMapping("/dresses")
    public List<Map<String, Object>> getDresses() {

        return db.queryForList("""
            SELECT d.*,
            COALESCE(AVG(r.rating), 0) AS rating,
            COUNT(r.id) AS review_count
            FROM dress d
            LEFT JOIN dress_review r ON r.dress_id = d.id
            WHERE d.active = true
            GROUP BY d.id
            ORDER BY d.id
            """);
    }

    @PostMapping("/admin/dresses")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> addDress(
            @Valid @RequestBody DressRequest d
    ) {

        return db.queryForMap("""
            INSERT INTO dress
            (name, category, color, price,
             sizes, image, description)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            RETURNING id
            """,
                d.name(), d.category(), d.color(),
                d.price(), d.sizes(), d.image(),
                d.description()
        );
    }

    @PutMapping("/admin/dresses/{id}")
    public Map<String, String> updateDress(
            @PathVariable int id,
            @Valid @RequestBody DressRequest d
    ) {

        int n = db.update("""
            UPDATE dress
            SET name=?, category=?, color=?,
                price=?, sizes=?, image=?,
                description=?
            WHERE id=? AND active=true
            """,
                d.name(), d.category(), d.color(),
                d.price(), d.sizes(), d.image(),
                d.description(), id
        );

        if (n == 0) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND
            );
        }

        return Map.of("message", "Dress updated");
    }

    @DeleteMapping("/admin/dresses/{id}")
    public Map<String, String> deleteDress(
            @PathVariable int id
    ) {

        int n = db.update("""
            UPDATE dress SET active=false
            WHERE id=? AND active=true
            """, id);

        if (n == 0) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND
            );
        }

        return Map.of("message", "Dress removed");
    }

    @GetMapping("/admin/statistics")
    public Map<String, Object> statistics() {

        return db.queryForMap("""
            SELECT
            (SELECT COUNT(*) FROM dress
             WHERE active=true) AS dresses,

            (SELECT COUNT(*) FROM customer_booking)
             AS bookings,

            (SELECT COUNT(*) FROM dress_review)
             AS reviews,

            (SELECT COALESCE(AVG(rating),0)
             FROM dress_review) AS average_rating
            """);
    }
}