
package com.example.rental.security;

import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.UserDetailsManager;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;

@Component
@Profile("init-users")
public class UserInitializer implements CommandLineRunner {

    private final UserDetailsManager users;
    private final PasswordEncoder encoder;

    public UserInitializer(
            UserDetailsManager users,
            PasswordEncoder encoder
    ) {
        this.users = users;
        this.encoder = encoder;
    }

    @Override
    @Transactional
    public void run(String... args) {

        // Create STAFF account
        createUser(
                System.getenv("CSS_STAFF_USERNAME"),
                System.getenv("CSS_STAFF_PASSWORD"),
                "STAFF"
        );

        // Create ADMIN account
        createUser(
                System.getenv("CSS_ADMIN_USERNAME"),
                System.getenv("CSS_ADMIN_PASSWORD"),
                "ADMIN"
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
                StandardCharsets.UTF_8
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

            System.out.println(
                    "Account created: " + username
                            + " | ROLE_" + role
            );

        } else {

            boolean correctRole = users
                    .loadUserByUsername(username)
                    .getAuthorities()
                    .stream()
                    .anyMatch(authority ->
                            authority.getAuthority()
                                    .equals("ROLE_" + role));

            if (!correctRole) {
                throw new IllegalStateException(
                        "Incorrect role for account: " + username
                );
            }

            System.out.println(
                    "Account already exists: " + username
                            + " | ROLE_" + role
            );
        }
    }
}
