# AEGIS Celery worker imajı — uv tabanlı, katman önbellekli.
# syntax=docker/dockerfile:1
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1

# Docling'in kullandığı OpenCV bu kütüphaneleri ister; yoksa PDF çıkarımı açılışta düşer.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libxcb1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 1) Bağımlılık manifestleri (önbellek).
COPY pyproject.toml uv.lock ./
COPY packages/core/pyproject.toml packages/core/pyproject.toml
COPY apps/api/pyproject.toml apps/api/pyproject.toml
COPY apps/worker/pyproject.toml apps/worker/pyproject.toml
# --group extraction: Docling (belge çıkarımı, E1.4/R2). PyTorch dahil ~2 GB'lık ağaç
# YALNIZ bu imaja kurulur; API imajı ve CI onu taşımaz.
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-install-workspace --no-dev --group extraction

# 2) Kaynak kod + kurulum.
COPY packages ./packages
COPY apps ./apps
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --group extraction

ENV PATH="/app/.venv/bin:$PATH"

# -B: gömülü beat (zamanlanmış işler; E1.3'te günlük yaptırım senkronu). Worker
# çoğaltılırsa beat ayrı servise alınmalı.
# Uygulama root ile çalışmaz. Yazdığı yerler: MASAK dosyası, zamanlayıcı durumu, ev dizinindeki
# model önbelleği ve RapidOCR'ın modellerini indirdiği paket klasörü.
RUN useradd --system --uid 10001 --create-home aegis \
    && mkdir -p /manifests/masak /var/lib/celery \
    && chown -R aegis /manifests /var/lib/celery \
    && find /app/.venv -type d -path "*rapidocr*/models" -exec chown -R aegis {} +
USER aegis

CMD ["celery", "-A", "aegis_worker.celery_app:celery_app", "worker", \
     "--loglevel=info", "--queues=aegis", "-B", \
     "--schedule=/var/lib/celery/beat-schedule"]
