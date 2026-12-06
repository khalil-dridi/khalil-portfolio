# =========================
# BUILD STAGE
# =========================
FROM maven:3.9-eclipse-temurin-21 AS builder

WORKDIR /workspace

# Copy Maven configuration
COPY pom.xml .

# Download dependencies
RUN mvn -B dependency:go-offline

# Copy source code
COPY src ./src

# Build Spring Boot application
RUN mvn -B -DskipTests clean package


# =========================
# RUNTIME STAGE
# =========================
FROM eclipse-temurin:21-jre

WORKDIR /app

# Create non-root application user
RUN groupadd --system app \
    && useradd --system --gid app --create-home app

# Prepare temporary profile image storage
RUN mkdir -p /app/var/profile-images \
    && chown -R app:app /app/var

# Copy generated JAR
COPY --from=builder --chown=app:app \
    /workspace/target/portfolio-backend-0.0.1-SNAPSHOT.jar \
    /app/app.jar

# Run as non-root user
USER app

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "/app/app.jar"]