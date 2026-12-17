# Build stage
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY app/package*.json ./
RUN npm config set fetch-retries 5 \
 && npm config set fetch-retry-mintimeout 20000 \
 && npm config set fetch-retry-maxtimeout 120000 \
 && npm install --no-audit --no-fund
COPY app/ ./
RUN npm run build

# Runtime stage
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4321
ENV HOST=0.0.0.0
ENV BOOKS_DIR=/books
ENV SCRIPTS_DIR=/app/scripts
ENV BACKEND_URL=http://127.0.0.1:8787
ENV PIP_DEFAULT_TIMEOUT=120

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip python3-venv ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
RUN pip install --no-cache-dir --retries 10 --timeout 120 pypdf ebooklib PyPDF2 pillow \
 && pip install --no-cache-dir --retries 10 --timeout 120 pymupdf

COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json

COPY pdf2cbz.py /app/scripts/pdf2cbz.py
COPY pdfToEpub.py /app/scripts/pdfToEpub.py
COPY updatePdfMeta.py /app/scripts/updatePdfMeta.py
COPY app/scripts/converters /app/scripts/converters
RUN chmod +x /app/scripts/*.py

EXPOSE 4321
CMD ["node", "./dist/server/entry.mjs"]
