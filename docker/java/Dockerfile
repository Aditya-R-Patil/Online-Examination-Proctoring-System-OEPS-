FROM eclipse-temurin:17-alpine

# Create unprivileged sandbox user
RUN addgroup -g 10001 -S sandbox && \
    adduser -u 10001 -S sandbox -G sandbox -h /sandbox

WORKDIR /sandbox

# Switch to unprivileged user
USER sandbox

CMD ["java"]
