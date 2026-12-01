FROM eclipse-temurin:17-alpine

RUN addgroup -g 1001 sandbox && adduser -D -u 1001 -G sandbox sandbox

USER sandbox
WORKDIR /tmp
CMD ["java"]
