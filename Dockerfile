
FROM maven:3.9-eclipse-temurin-21 AS build

WORKDIR /src

COPY pom.xml .
COPY rental-domain/pom.xml rental-domain/pom.xml
COPY rental-app/pom.xml rental-app/pom.xml

COPY rental-domain/src rental-domain/src
COPY rental-app/src rental-app/src

RUN mvn -B -ntp -DskipTests package

FROM eclipse-temurin:21-jre-jammy

WORKDIR /app

RUN useradd --system --uid 10001 app

COPY --from=build /src/rental-app/target/rental-app-1.0-SNAPSHOT.jar app.jar

USER app

EXPOSE 8080

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
