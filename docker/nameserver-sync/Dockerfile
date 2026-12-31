# Built from the repo root by compose.yaml. Bun is only used to turn the TypeScript into one file.
FROM oven/bun:1.4-alpine AS build
WORKDIR /app
COPY src/lib/technitium.ts src/lib/
COPY docker/nameserver-sync/sync.ts docker/nameserver-sync/
RUN bun build docker/nameserver-sync/sync.ts --outfile /sync.js

FROM alpine:3.23
RUN apk add --no-cache curl quickjs
COPY --from=build /sync.js /
USER nobody
CMD ["qjs", "--std", "-m", "/sync.js"]
