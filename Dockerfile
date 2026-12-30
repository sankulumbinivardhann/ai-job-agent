# syntax=docker/dockerfile:1
#
# The whole app as ONE image / ONE service: the Node API serves the built React app too.
# Used by Render (render.yaml). Build locally with:  docker build -t job-agent .
#
# (docker-compose.yml still runs the client and server as separate containers for local use.)

# ---- 1. Build the React app ----
FROM node:24-alpine AS client
WORKDIR /client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
# Empty on purpose: the browser calls /api and /auth on the same origin that served the page.
ENV VITE_API_BASE_URL=""
RUN npm run build

# ---- 2. Server production dependencies ----
FROM node:24-alpine AS deps
WORKDIR /app
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---- 3. Runtime: API + MCP job-search server + the built web app ----
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY server/package.json server/mcp.config.json ./
COPY server/src ./src
COPY server/scripts ./scripts
# frontend.js serves this folder (src/../public)
COPY --from=client /client/dist ./public

# Secrets are never baked into the image: the host passes them as environment variables.
USER node
EXPOSE 4000
CMD ["node", "src/server.js"]
