FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B -q dependency:go-offline
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B -q clean package -DskipTests

FROM eclipse-temurin:21-jre-alpine
LABEL app=jyotish
WORKDIR /app
COPY --from=build /app/target/consultastro-backend-1.0.0.jar app.jar
RUN adduser -S -D -H -u 1001 app
USER app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --start-interval=3s CMD wget -qO /dev/null http://127.0.0.1:${PORT:-8080}/api/v1/public/health || exit 1
# exec makes Java receive the stop signal, so requests in progress are finished first.
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
