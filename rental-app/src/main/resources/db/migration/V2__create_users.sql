CREATE TABLE users (
                       username VARCHAR(100) PRIMARY KEY,
                       password VARCHAR(255) NOT NULL,
                       enabled BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE authorities (
                             username VARCHAR(100) NOT NULL,
                             authority VARCHAR(50) NOT NULL,

                             CONSTRAINT fk_authorities_users
                                 FOREIGN KEY (username)
                                     REFERENCES users(username)
                                     ON DELETE CASCADE,

                             CONSTRAINT unique_user_authority
                                 UNIQUE (username, authority)
);