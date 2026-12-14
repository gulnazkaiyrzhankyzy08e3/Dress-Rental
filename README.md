
# Belle Bloom — Dress Rental

**Course:** CSS-3008 Corporate Development  
**University:** Narxoz University  
**Team:** Gulnaz, Aruzhan, Nargiza

## Product

We build Belle Bloom Dress Rental.

Belle Bloom is an online dress rental application.
Customers can register, choose dresses, book dresses,
add favorites, write reviews and request returns.

Staff manage customer bookings and rental statuses.
Administrators manage the dress catalog.

## Core item

The core item is Rental.

People track dress rentals from booking to return.

Each rental has:

- UUID
- Business key
- Title
- Status
- Creation date

## Status table

| From | To | Allowed |
|---|---|---|
| BOOKED | RENTED | Yes |
| RENTED | RETURNED | Yes |
| BOOKED | RETURNED | No |
| RETURNED | BOOKED | No |

## Forbidden — why

- BOOKED → RETURNED: A customer cannot return a dress before receiving it.
- RETURNED → BOOKED: A completed rental cannot be reopened. A new booking must be created.

## Technology Stack

- Java 21
- Maven
- Spring Boot 3.4.5
- Spring Security
- JWT HS256
- BCrypt
- PostgreSQL 16
- JPA and Hibernate
- Flyway
- REST API
- Swagger / OpenAPI
- Spring Boot Actuator
- HTML, CSS and JavaScript
- JUnit 5
- Mockito
- RestClient
- Docker and Docker Compose
- GitHub Actions
- Render

## Architecture

The application is a modular monolith with two Maven modules.

### rental-domain

Contains business logic:

- RentalId
- RentalStatus
- RentalPolicy
- RentalRule
- TransitionRule
- StopFactorRule
- RentalNotifier
- Domain exceptions

The domain module is independent of Spring Boot and JPA.

### rental-app

Contains application infrastructure:

- REST controllers
- Services
- Security configuration
- JWT authentication
- JPA persistence
- Database migrations
- Downstream HTTP client
- Frontend

The application uses one PostgreSQL database.

The notification component could become an independent service in the future.

## Security

The application uses JWT authentication and BCrypt password hashing.

### Roles

| Role | Permissions |
|---|---|
| CUSTOMER | Register, book dresses, view own bookings, request returns, add favorites and reviews |
| STAFF | Manage bookings, hand over dresses and confirm returns |
| ADMIN | Manage the dress catalog and administrative functions |

The current application implements three roles.

JWT configuration:

- Algorithm: HS256
- Token type: Bearer
- Expiration: 900 seconds (15 minutes)
- Stateless authentication
- Role-based authorization
- Password hashing with BCrypt

Production secrets are provided through environment variables.

## REST API

| Method | Endpoint | Description |
|---|---|---|
| POST | /api/v1/auth/login | Login |
| GET | /api/me | Current user |
| POST | /api/v1/rentals | Create rental |
| GET | /api/v1/rentals/{id} | Find rental |
| POST | /api/v1/rentals/{id}/start | Start rental |
| POST | /api/v1/rentals/{id}/complete | Complete rental |
| GET | /api/v1/dresses | Dress catalog |

### HTTP Status Codes

| Code | Meaning |
|---|---|
| 200 | Success |
| 201 | Created |
| 400 | Validation error |
| 401 | Unauthenticated |
| 403 | Forbidden |
| 404 | Not found |
| 409 | Duplicate or conflict |
| 500 | Internal server error |

API errors use the following structure:

```json
{
  "code": "FORBIDDEN",
  "message": "not allowed for your role",
  "correlationId": "rental-4421"
}
```

## Database

PostgreSQL is used as the main database.

Flyway manages database migrations.

- V1 — Rental table
- V2 — Users and authorities
- V3 — User constraints
- V4 — Customer tables
- V5 — Customer role
- V6 — Password reset table
- V7 — Remove legacy manager role
- V8 — Dress catalog, reviews and favorites
- V9 — Admin role

Hibernate uses ddl-auto: validate.

The database uses UUID, primary keys, foreign keys,
UNIQUE constraints and CHECK constraints.

## Downstream

The application sends POST /notifications after
the BOOKED to RENTED transition commits.

The notification is a side effect after commit.

| Downstream result | Rental status | API response |
|---|---|---|
| Success | RENTED | 200 |
| Timeout | RENTED | 200 |
| HTTP 429 | RENTED | 200 |
| HTTP 5xx | RENTED | 200 |
| Other HTTP 4xx | RENTED | 200 |

The application uses RestClient.

- Connect timeout: 2 seconds
- Read timeout: 2 seconds
- Timeout test: 200 milliseconds
- One notification attempt
- No retry loop

A repeated start request for an already RENTED rental
does not send another notification.

## Correlation ID

The application uses X-Correlation-Id to track requests.

The correlation ID is included in:

- HTTP request headers
- HTTP response headers
- API error responses
- Outbound HTTP requests
- Application logs

Invalid or missing correlation IDs are replaced with a UUID.

## Configuration

The application supports dev and prod profiles.

Production environment variables:

- SPRING_PROFILES_ACTIVE
- CSS_DB_URL
- CSS_DB_USER
- CSS_DB_PASSWORD
- CSS_JWT_SECRET
- CSS_STAFF_USERNAME
- CSS_STAFF_PASSWORD
- CSS_ADMIN_USERNAME
- CSS_ADMIN_PASSWORD
- CSS_DOWNSTREAM_BASE_URL
- CSS_DOWNSTREAM_TIMEOUT

Production passwords and JWT secrets must not be
committed to Git.

## Testing

The project includes:

- Domain policy tests
- Rental ID validation tests
- Mockito tests
- Transaction rollback tests
- Duplicate rental tests
- REST controller tests
- JWT tests
- Downstream timeout tests
- Correlation ID tests

Run all tests:

```bash
mvn clean verify
```

## Local Development

Start the PostgreSQL container:

```bash
docker compose up -d postgres
```

Configure IntelliJ environment variables.

Local database URL:

```text
jdbc:postgresql://localhost:5433/css
```

Run Application.java using the dev profile.

Local application:

http://localhost:8080

Local Swagger:

http://localhost:8080/swagger-ui.html

## Docker

Build the Docker image:

```bash
docker build -t dress-rental:local .
```

After configuring the required environment variables,
start the application and database:

```bash
docker compose up -d --build
```

Check containers:

```bash
docker ps
```

Docker application:

http://localhost:8081

## Actuator

Expected health response:

```json
{
  "status": "UP"
}
```

| Endpoint | Expected HTTP status |
|---|---|
| /actuator/health | 200 |
| /actuator/info | 200 |
| /actuator/env | 404 |
| /actuator/heapdump | 404 |
| /actuator/metrics | 404 |

## Continuous Integration

GitHub Actions is configured in:

.github/workflows/ci.yml

The verify job uses:

- Ubuntu
- Temurin Java 21
- PostgreSQL 16
- Maven

The workflow runs on push and pull request events.

Verification command:

```bash
mvn -B -ntp verify
```

## Continuous Deployment

The deployment job depends on the verify job.

Deployment is configured to run only after successful
verification and a push to the main branch.

The Render deployment hook is stored in the
RENDER_DEPLOY_HOOK GitHub secret.

## Production Deployment

Hosting platform: Render

Application: Docker Web Service

Database: PostgreSQL

Profile: prod

Frontend:

https://belle-bloom-rental.onrender.com

Swagger:

https://belle-bloom-rental.onrender.com/swagger-ui.html

Health:

https://belle-bloom-rental.onrender.com/actuator/health

Database creation date: TO BE CONFIRMED

Successful CI run URL: TO BE CONFIRMED

## Freeze

After successful public health checks and CI verification,
only bug fixes, documentation updates and necessary
configuration fixes are allowed until the final defense.

## Conclusion

Belle Bloom Dress Rental provides an online platform
for dress booking and rental management.

The project demonstrates Java domain modeling,
Spring Boot, database management, REST API,
security, testing, integration and deployment.
