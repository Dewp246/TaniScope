# Stage 1: Build frontend assets (Vite Plus + React + Tailwind)
FROM node:24-slim AS frontend
WORKDIR /app
COPY .npmrc package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts ./
COPY resources ./resources
COPY public ./public
COPY database/data ./database/data
RUN npm run build

# Stage 2: Build Rust release binary
FROM rust:1.100-slim-bookworm AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config libssl-dev ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY .cargo ./.cargo
COPY Cargo.toml Cargo.lock build.rs ./
COPY src ./src
COPY database ./database
COPY resources/views ./resources/views
COPY --from=frontend /app/public/build ./public/build
RUN cargo build --release

# Stage 3: Lightweight runtime image
FROM debian:bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libssl3 curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/taniscope /app/taniscope
COPY --from=frontend /app/public /app/public
COPY --from=builder /app/resources/views /app/resources/views
COPY --from=builder /app/database /app/database

ENV APP_ENV=production \
    APP_DEBUG=false \
    SERVER_HOST=0.0.0.0 \
    SERVER_PORT=8000

EXPOSE 8000
CMD ["/app/taniscope"]
