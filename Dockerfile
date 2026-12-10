# ReleaseCalendar: the API serving the built SPA, in one container (ADR-0016).
# The Node version matches the dev container; CI uses the same one.
ARG NODE_IMAGE=node:26.14.0-slim

# --- Build stage: all dependencies, then the SPA build (apps/web/dist) ---------------------
FROM ${NODE_IMAGE} AS build
WORKDIR /app

# Manifests first, so the dependency layer is cached until they change.
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
# --ignore-scripts: no dependency runs install scripts. better-sqlite3 ships prebuilt binaries;
# without this flag npm would try to compile it with node-gyp (Q19).
RUN npm ci --ignore-scripts --no-audit --no-fund

COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build -w @releasecalendar/web

# --- Runtime stage: production dependencies of the API only, non-root ----------------------
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN npm ci --omit=dev --workspace @releasecalendar/api --ignore-scripts --no-audit --no-fund \
  && npm cache clean --force

# Node runs the TypeScript source directly (type stripping): no compile step for the API.
COPY packages/shared/src packages/shared/src
COPY apps/api/src apps/api/src
COPY apps/api/drizzle apps/api/drizzle
COPY --from=build /app/apps/web/dist apps/web/dist
# Tests and test helpers are not needed at runtime.
RUN find apps/api/src packages/shared/src -name '*.test.ts' -delete \
  && rm -rf apps/api/src/test-support

# The SQLite database and its backups live on a volume (ADR-0010). The image's "node" user
# owns /data, so a new named volume gets that owner too.
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

# CONFIG_PATH must point to a mounted configuration file (see docker-compose.yml).
CMD ["node", "apps/api/src/main.ts"]
