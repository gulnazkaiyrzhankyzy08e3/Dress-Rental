package com.example.rental.security;

import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.JdbcUserDetailsManager;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("init-users")
public class UserInitializer implements CommandLineRunner {

    private final JdbcUserDetailsManager users;
    private final PasswordEncoder encoder;

    public UserInitializer(
            JdbcUserDetailsManager users,
            PasswordEncoder encoder
    ) {
        this.users = users;
        this.encoder = encoder;
    }

    @Override
    @Transactional
    public void run(String... args) {

        createUser(
                System.getenv("CSS_STAFF_USERNAME"),
                System.getenv("CSS_STAFF_PASSWORD"),
                "STAFF"
        );

    }

    private void createUser(
            String username,
            String password,
            String role
    ) {

        if (username == null || username.isBlank()
                || password == null || password.isBlank()) {
            throw new IllegalStateException(
                    "Missing account configuration for " + role
            );
        }

        if (password.length() < 8
                || password.getBytes(
                java.nio.charset.StandardCharsets.UTF_8
        ).length > 72) {
            throw new IllegalStateException(
                    "Invalid password length for " + role
            );
        }

        if (!users.userExists(username)) {

            users.createUser(
                    User.withUsername(username)
                            .password(encoder.encode(password))
                            .roles(role)
                            .build()
            );
        }
    }
}