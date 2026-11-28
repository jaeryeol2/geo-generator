# Multi-stage build. The runtime stage keeps the full node_modules (not
# Next's `output: "standalone"` trace) because `npm start` shells out to the
# Prisma CLI (`prisma migrate deploy`, `prisma db seed`) and the dotenvx CLI
# before `next start` ever runs - those need the real CLIs and prisma/seed.ts
# (executed via tsx, not compiled), not just the .next build output.

FROM node:24-bookworm-slim AS builder
WORKDIR /app

# python3/make/g++ let native deps (better-sqlite3) build if no prebuilt
# binary matches this platform; harmless no-op when a prebuilt binary exists.
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@12.4.2 --activate

# pnpm-workspace.yaml carries allowBuilds (better-sqlite3, prisma, ...) and
# overrides - install must see it, or native builds get skipped.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm run db:generate
RUN pnpm run build

FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV CHROME_BIN=/usr/bin/chromium

RUN corepack enable && corepack prepare pnpm@12.4.2 --activate

# System Chromium for src/lib/scraper/url-scraper.ts's headless-browser
# scrape path (it looks for CHROME_BIN, then falls back to well-known paths -
# this one matches Debian's chromium package).
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app ./

EXPOSE 3000
CMD ["pnpm", "run", "start"]
