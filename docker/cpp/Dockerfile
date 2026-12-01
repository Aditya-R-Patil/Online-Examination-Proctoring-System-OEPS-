FROM alpine:3.19

# Install GCC, G++, libc-dev
RUN apk add --no-cache gcc g++ musl-dev && \
    addgroup -g 10001 -S sandbox && \
    adduser -u 10001 -S sandbox -G sandbox -h /sandbox

WORKDIR /sandbox

# Switch to unprivileged user
USER sandbox

CMD ["g++"]
