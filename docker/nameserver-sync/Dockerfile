FROM alpine:3.23
RUN apk add --no-cache curl jq
COPY sync.sh /
USER nobody
CMD ["sh", "/sync.sh"]
