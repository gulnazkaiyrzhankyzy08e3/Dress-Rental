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

RUN groupadd --system app && \
    useradd --system --gid app app

COPY --from=build /src/rental-app/target/*.jar /app/app.jar

USER app

EXPOSE 8080

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=65.0", "-jar", "/app/app.jar"]
