# syntax=docker/dockerfile:1

# ---- Dependencies: production packages only (nodemon and other dev tools are left out) ----
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---- Runtime ----
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package.json mcp.config.json ./
COPY src ./src
COPY scripts ./scripts

# Secrets are never baked into the image: pass them at runtime (docker compose env_file / -e).
# The MCP job-search server (src/mcp-servers/job-search) is started by the API as a child
# process from this same image, so it needs no container of its own.
USER node
EXPOSE 4000

# /api/health returns 200 only when MongoDB is connected
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
