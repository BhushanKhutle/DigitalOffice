FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
# Unit tests run as part of the image build (they need no database). A failing test stops the deploy.
RUN mvn -q -B package

FROM eclipse-temurin:21-jre
WORKDIR /app
# curl is used only by the container health check
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/* \
 && useradd -r -u 1001 appuser
COPY --from=build /app/target/*.jar /app/app.jar
USER appuser
EXPOSE 8080
ENV TZ=Asia/Kolkata
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8080/actuator/health || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-Duser.timezone=Asia/Kolkata", "-jar", "/app/app.jar"]
