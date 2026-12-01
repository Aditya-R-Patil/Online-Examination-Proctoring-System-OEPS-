FROM alpine:3.18

RUN apk add --no-cache g++ libstdc++ && \
    addgroup -g 1001 sandbox && adduser -D -u 1001 -G sandbox sandbox

USER sandbox
WORKDIR /tmp
CMD ["sh"]
