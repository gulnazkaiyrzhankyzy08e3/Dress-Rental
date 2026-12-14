package com.example.rental.handler;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class ReviewController {

    private final JdbcTemplate db;

    public ReviewController(JdbcTemplate db) {
        this.db = db;
    }

    public record ReviewRequest(
            @Min(1) @Max(5) int rating,
            @NotBlank @Size(max = 1000) String comment
    ) {}

    @GetMapping("/dresses/{id}/reviews")
    public List<Map<String, Object>> reviews(
            @PathVariable int id
    ) {
        return db.queryForList("""
            SELECT id, rating, comment, created_at
            FROM dress_review
            WHERE dress_id=?
            ORDER BY created_at DESC
            """, id);
    }

    @PostMapping("/dresses/{id}/reviews")
    public Map<String, String> addReview(
            @PathVariable int id,
            @Valid @RequestBody ReviewRequest r,
            Authentication auth
    ) {
        int n = db.update("""
            INSERT INTO dress_review
            (dress_id, username, rating, comment)
            SELECT id, ?, ?, ?
            FROM dress
            WHERE id=? AND active=true
            ON CONFLICT (dress_id, username)
            DO UPDATE SET
                rating=EXCLUDED.rating,
                comment=EXCLUDED.comment,
                created_at=CURRENT_TIMESTAMP
            """,
                auth.getName(),
                r.rating(),
                r.comment(),
                id
        );

        if (n == 0) {
            throw new org.springframework.web.server
                    .ResponseStatusException(
                    org.springframework.http.HttpStatus.NOT_FOUND
            );
        }

        return Map.of("message", "Review saved");
    }

    @DeleteMapping("/admin/reviews/{id}")
    public Map<String, String> deleteReview(
            @PathVariable long id
    ) {
        db.update(
                "DELETE FROM dress_review WHERE id=?",
                id
        );

        return Map.of("message", "Review deleted");
    }
}