# syntax=docker/dockerfile:1

# Production image for Alinhamento Brasil (Next.js standalone output).
#
# NEXT_PUBLIC_* values are inlined by Next.js at build time, so they are build
# args here. Server-only secrets (SUPABASE_SERVICE_ROLE_KEY, GITHUB_TOKEN) are
# injected at runtime and must never be passed as build args.

ARG NODE_VERSION=24-alpine

FROM node:${NODE_VERSION} AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:${NODE_VERSION} AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /app

ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ARG NEXT_PUBLIC_SITE_NAME="Alinhamento Brasil"
ARG NEXT_PUBLIC_CONTACT_EMAIL=contato@exemplo.org
ARG NEXT_PUBLIC_DEMO_MODE=false
ARG NEXT_PUBLIC_GITHUB_OAUTH_ENABLED=false

ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL} \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_ANON_KEY} \
    NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_PUBLIC_SITE_NAME=${NEXT_PUBLIC_SITE_NAME} \
    NEXT_PUBLIC_CONTACT_EMAIL=${NEXT_PUBLIC_CONTACT_EMAIL} \
    NEXT_PUBLIC_DEMO_MODE=${NEXT_PUBLIC_DEMO_MODE} \
    NEXT_PUBLIC_GITHUB_OAUTH_ENABLED=${NEXT_PUBLIC_GITHUB_OAUTH_ENABLED}

# Fail early with a clear message instead of baking an unusable build.
RUN set -eu; \
    : "${NEXT_PUBLIC_SUPABASE_URL:?Build arg NEXT_PUBLIC_SUPABASE_URL is required}"; \
    : "${NEXT_PUBLIC_SUPABASE_ANON_KEY:?Build arg NEXT_PUBLIC_SUPABASE_ANON_KEY is required}"; \
    : "${NEXT_PUBLIC_SITE_URL:?Build arg NEXT_PUBLIC_SITE_URL is required}"

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:${NODE_VERSION} AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
