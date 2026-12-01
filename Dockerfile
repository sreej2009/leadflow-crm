# LeadFlow: one container serving both the React app and the Spring Boot API from the same origin
# (so the frontend's relative /api calls work in production with no CORS setup).

# 1) Build the frontend
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2) Build the backend with the frontend bundled as static resources
FROM maven:3.9.9-eclipse-temurin-21 AS api
WORKDIR /api
COPY backend/pom.xml ./
RUN mvn -q -B dependency:go-offline
COPY backend/src ./src
COPY --from=web /web/dist ./src/main/resources/static
RUN mvn -q -B -DskipTests package

# 3) Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=api /api/target/leadflow-backend-*.jar app.jar
# Fit comfortably in small (512 MB) instances.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+UseSerialGC"
EXPOSE 8080
CMD ["java", "-jar", "app.jar"]
