# Runs scripts/sync-nameservers.mjs every 5 minutes. Built from the repo root by compose.yaml.
FROM oven/bun:1.4-alpine
WORKDIR /app
COPY scripts/sync-nameservers.mjs scripts/
COPY src/lib/technitium.ts src/lib/
USER bun
# A failed or stuck sync is logged and tried again next time.
CMD ["sh", "-c", "while true; do timeout 60 bun scripts/sync-nameservers.mjs || echo 'Sync failed, trying again in 5 minutes.' >&2; sleep 300; done"]
