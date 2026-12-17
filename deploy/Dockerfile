# ---------- web (Vite/React) ----------
FROM node:22-bookworm-slim AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

# ---------- server (Rust) ----------
FROM rust:1-bookworm AS server
WORKDIR /src/server
COPY server/Cargo.toml server/Cargo.lock ./
COPY server/src ./src
COPY db /src/db
RUN cargo build --release

# ---------- runtime ----------
FROM debian:bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=server /src/server/target/release/nervy-books-server /usr/local/bin/nervy-books-server
COPY --from=web /src/web/dist ./web/dist

ENV BIND=0.0.0.0:8787 \
    WEB_DIST=/app/web/dist \
    BOOKS_ROOT=/books \
    COOKIE_SECURE=auto

EXPOSE 8787
VOLUME ["/books"]
CMD ["nervy-books-server"]
