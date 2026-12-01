# Duncit Speech Intelligence: Faster-Whisper behind a private HTTP API.
# Build: docker build -t duncit-speech-intelligence services/speech-intelligence
# Optional extras (space separated): --build-arg EXTRAS="gpu diarization"
FROM python:3.12-slim-bookworm

ARG EXTRAS=""

RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /srv
COPY requirements*.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
 && for extra in $EXTRAS; do pip install --no-cache-dir -r "requirements-$extra.txt"; done

COPY app ./app

# The volumes belong to the service's own user; nothing here runs as root.
RUN useradd --system --uid 10001 --home-dir /srv speech \
 && mkdir -p /data /models \
 && chown -R speech /data /models
USER speech

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    HF_HUB_DISABLE_TELEMETRY=1 \
    HF_HOME=/data/hf \
    WHISPER_DATA_DIR=/data \
    WHISPER_MODEL_CACHE_DIR=/models
VOLUME ["/data", "/models"]
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --retries=5 --start-period=30s \
  CMD curl -fsS http://localhost:8000/health || exit 1

CMD ["uvicorn", "app.main:build", "--factory", "--host", "0.0.0.0", "--port", "8000", "--no-access-log", "--timeout-graceful-shutdown", "30"]
