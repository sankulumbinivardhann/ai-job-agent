# syntax=docker/dockerfile:1

# ---- Build the React app ----
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# Empty by default: the browser calls /api and /auth on the same origin, and nginx forwards
# them to the API. That keeps the session cookie same-origin, which login relies on.
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

# ---- Serve the static files and proxy the API with nginx ----
FROM nginx:stable-alpine

# The nginx image runs envsubst on /etc/nginx/templates/*.template at startup
# (only for variables that are set), so the API address can be changed at runtime.
ENV API_UPSTREAM=http://server:4000
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz >/dev/null || exit 1
