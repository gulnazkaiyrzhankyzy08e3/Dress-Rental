package com.example.rental.handler;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/favorites")
public class FavoriteController {

    private final JdbcTemplate db;

    public FavoriteController(JdbcTemplate db) {
        this.db = db;
    }

    @GetMapping
    public List<Integer> favorites(Authentication auth) {

        return db.queryForList("""
            SELECT f.dress_id
            FROM dress_favorite f
            JOIN dress d ON d.id=f.dress_id
            WHERE f.username=? AND d.active=true
            """,
                Integer.class,
                auth.getName()
        );
    }

    @PostMapping("/{id}")
    public Map<String, String> add(
            @PathVariable int id,
            Authentication auth
    ) {
        db.update("""
            INSERT INTO dress_favorite
            (username, dress_id)
            SELECT ?, id FROM dress
            WHERE id=? AND active=true
            ON CONFLICT DO NOTHING
            """, auth.getName(), id);

        return Map.of("message", "Added to favorites");
    }

    @DeleteMapping("/{id}")
    public Map<String, String> remove(
            @PathVariable int id,
            Authentication auth
    ) {
        db.update("""
            DELETE FROM dress_favorite
            WHERE username=? AND dress_id=?
            """, auth.getName(), id);

        return Map.of("message", "Removed from favorites");
    }
}