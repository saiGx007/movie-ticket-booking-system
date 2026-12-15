FROM eclipse-temurin:17-jdk AS build
WORKDIR /build/backend
COPY backend/.mvn .mvn
COPY backend/mvnw backend/pom.xml ./
COPY backend/src src
COPY docs/openapi.yml /build/docs/openapi.yml
RUN sed -i 's/\r$//' mvnw && ./mvnw -B package -DskipTests

FROM eclipse-temurin:17-jre
COPY --from=build /build/backend/target/backend-1.0.0.jar /app.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java","-jar","/app.jar"]
