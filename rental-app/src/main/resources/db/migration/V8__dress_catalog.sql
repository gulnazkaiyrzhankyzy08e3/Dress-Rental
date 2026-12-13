CREATE TABLE dress (
                       id SERIAL PRIMARY KEY,
                       name VARCHAR(150) NOT NULL,
                       category VARCHAR(50) NOT NULL,
                       color VARCHAR(50) NOT NULL,
                       price INTEGER NOT NULL CHECK (price > 0),
                       sizes VARCHAR(50) NOT NULL,
                       image TEXT NOT NULL,
                       description TEXT NOT NULL DEFAULT '',
                       active BOOLEAN NOT NULL DEFAULT TRUE
);

INSERT INTO dress
(id, name, category, color, price, sizes, image)
VALUES
    (1,'Rose Enchantée','Ball gowns','Pink',18000,'XS S M','/images/dress-1.jpg'),
    (2,'Midnight Cinderella','Ball gowns','Blue',22000,'S M L','/images/dress-2.jpg'),
    (3,'Golden Belle','Evening','Gold',19000,'XS S M','/images/dress-3.jpg'),
    (4,'Lavender Dream','Evening','Purple',15000,'S M L','/images/dress-4.jpg'),
    (5,'Pearl Swan','Bridal','White',28000,'XS S M L','/images/dress-5.jpg'),
    (6,'Ruby Romance','Evening','Red',17000,'S M','/images/dress-6.jpg'),
    (7,'Garden Fairy','Ball gowns','Green',16000,'XS S M','/images/dress-7.jpg'),
    (8,'Blush Vow','Bridal','Pink',25000,'S M L','/images/dress-8.jpg'),
    (9,'Moonlight Muse','Evening','Blue',20000,'XS M L','/images/dress-9.jpg'),
    (10,'Emerald Queen','Evening','Green',24000,'S M L','/images/dress-10.jpg'),
    (11,'Peach Aurora','Ball gowns','Peach',21000,'XS S M','/images/dress-11.jpg'),
    (12,'Silver Stardust','Evening','Silver',26000,'S M L','/images/dress-12.jpg'),
    (13,'Ivory Duchess','Bridal','White',35000,'XS S M L','/images/dress-13.jpg'),
    (14,'Black Velvet','Evening','Black',23000,'S M L','/images/dress-14.jpg'),
    (15,'Floral Fantasy','Ball gowns','Pink',27000,'XS S M','/images/dress-15.jpg');

SELECT setval(
               pg_get_serial_sequence('dress', 'id'),
               15
       );

ALTER TABLE customer_booking
DROP CONSTRAINT IF EXISTS customer_booking_dress_id_check;

ALTER TABLE customer_booking
    ADD CONSTRAINT fk_booking_dress
        FOREIGN KEY (dress_id) REFERENCES dress(id);

CREATE TABLE dress_review (
                              id BIGSERIAL PRIMARY KEY,
                              dress_id INTEGER NOT NULL REFERENCES dress(id),
                              username VARCHAR(100) NOT NULL,
                              rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
                              comment VARCHAR(1000) NOT NULL,
                              created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                              UNIQUE (dress_id, username)
);

CREATE TABLE dress_favorite (
                                username VARCHAR(100) NOT NULL,
                                dress_id INTEGER NOT NULL REFERENCES dress(id),
                                PRIMARY KEY (username, dress_id)
);