# Dress Rental — Corporate Development

**Course:** CSS-3008 Corporate Development

**Lab:** Lab 6 — Integrations, Docker, CI and Freeze

## Project Overview

Dress Rental is a clothing rental management application built with Java 21, Spring Boot and PostgreSQL.

## Rental Statuses

- BOOKED — a dress is booked.
- RENTED — a dress is rented.
- RETURNED — a dress is returned.

## Security

The application uses JWT authentication and two roles:

- STAFF
- MANAGER

Production secrets are provided through environment variables.

## Downstream

The application sends POST /notifications after the BOOKED to RENTED transition commits.

The notification is a side effect after commit.

If the downstream service times out, returns HTTP 429, HTTP 5xx or rejects the request with another HTTP 4xx status, the rental remains RENTED and the API returns HTTP 200.

A repeated start request for an already RENTED rental does not send another notification.

The POST request is attempted once.

Connect timeout: 2 seconds.

Read timeout: 2 seconds.

The socket timeout test uses 200 milliseconds.

No read to retry.

## Correlation ID

The same X-Correlation-Id is used in the request, response, error body, outbound request and application logs.

Invalid or missing correlation IDs are replaced with a generated UUID.

## Observability

The application uses logs and in-process metrics.

Passwords, personal data and JWT tokens are not included in downstream failure logs.

Only health and info actuator endpoints are exposed.

## Testing

Run:

`mvn -q verify`

## Docker

Build the image:

`docker build -t dress-rental:local .`

Run the container in PowerShell:

`$secret = Read-Host "Enter JWT secret"`

`docker run --rm -p 8080:8080 -e SPRING_PROFILES_ACTIVE=prod -e CSS_DB_URL=jdbc:postgresql://host.docker.internal:5432/css -e CSS_DB_USER=css -e CSS_DB_PASSWORD=css -e "CSS_JWT_SECRET=$secret" -e CSS_DOWNSTREAM_BASE_URL=http://host.docker.internal:9090 dress-rental:local`

## Local Health Check

Expected results:

| Endpoint | HTTP Status |
|---|---|
| /actuator/health | 200 |
| /actuator/env | 404 |
| /actuator/metrics | 404 |
| /actuator/heapdump | 404 |

Expected health response: {"status":"UP"}

## Continuous Integration

GitHub Actions runs Maven verify with Java 21 and PostgreSQL 16.Dress Rental — Corporate Development
Course: CSS-3008 Corporate Development

Lab: Lab 6 — Integrations, Docker, CI and Freeze

Project Overview
Dress Rental is a clothing rental management application built with Java 21, Spring Boot and PostgreSQL.

Rental Statuses
BOOKED — a dress is booked.
RENTED — a dress is rented.
RETURNED — a dress is returned.
Security
The application uses JWT authentication and two roles:

CUSTOMER — junior: register, book, view own bookings, request return.
STAFF — senior: book for a registered customer, view all bookings, hand over and confirm return.
V7 disables legacy manager-only accounts and removes their role without deleting rental records.

Production secrets are provided through environment variables.

Downstream
The application sends POST /notifications after the BOOKED to RENTED transition commits.

The notification is a side effect after commit.

If the downstream service times out, returns HTTP 429, HTTP 5xx or rejects the request with another HTTP 4xx status, the rental remains RENTED and the API returns HTTP 200.

A repeated start request for an already RENTED rental does not send another notification.

The POST request is attempted once.

Connect timeout: 2 seconds.

Read timeout: 2 seconds.

The socket timeout test uses 200 milliseconds.

No read to retry.

Correlation ID
The same X-Correlation-Id is used in the request, response, error body, outbound request and application logs.

Invalid or missing correlation IDs are replaced with a generated UUID.

Observability
The application uses logs and in-process metrics.

Passwords, personal data and JWT tokens are not included in downstream failure logs.

Only health and info actuator endpoints are exposed.

Testing
Run:

mvn -q verify

Docker
Build the image:

docker build -t dress-rental:local .

Run the container in PowerShell:

$secret = Read-Host "Enter JWT secret"

docker run --rm -p 8080:8080 -e SPRING_PROFILES_ACTIVE=prod -e CSS_DB_URL=jdbc:postgresql://host.docker.internal:5432/css -e CSS_DB_USER=css -e CSS_DB_PASSWORD=css -e "CSS_JWT_SECRET=$secret" -e CSS_DOWNSTREAM_BASE_URL=http://host.docker.internal:9090 dress-rental:local

Local Health Check
Expected results:

Endpoint	HTTP Status
/actuator/health	200
/actuator/env	404
/actuator/metrics	404
/actuator/heapdump	404
Expected health response: {"status":"UP"}

Continuous Integration
GitHub Actions runs Maven verify with Java 21 and PostgreSQL 16.

There is no deployment job.

Green Actions run URL: PENDING

Freeze
After local health and CI verification succeed, only bug fixes and documentation updates are allowed until the final defense.

There is no deployment job.

Green Actions run URL: PENDING

## Freeze

After local health and CI verification succeed, only bug fixes and documentation updates are allowed until the final defense.