# Meeting Notetaker capture worker (services/meeting-worker/README.md).
# Build context: services/meeting-worker. A headful Chromium inside Xvfb joins a
# Google Meet call as a guest; PulseAudio + ffmpeg record only the call's audio.
FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
# Debian's Chromium (not Playwright's download): headful, with the codecs Meet uses.
# pulseaudio-utils is pactl. fonts-noto-core covers Latin and the Indic scripts.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       chromium pulseaudio pulseaudio-utils xvfb ffmpeg \
       fonts-noto-core fonts-noto-color-emoji dumb-init ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && rm -rf /root/.npm
COPY src ./src
COPY docker-entrypoint.sh /usr/local/bin/meeting-worker-entrypoint
RUN chmod 755 /usr/local/bin/meeting-worker-entrypoint \
    && mkdir -p /work && chown node:node /work
ENV PORT=2070 \
    WORK_DIR=/work \
    CHROMIUM_PATH=/usr/bin/chromium \
    FFMPEG_PATH=/usr/bin/ffmpeg \
    PACTL_PATH=/usr/bin/pactl \
    DISPLAY=:99 \
    HOME=/home/node \
    XDG_RUNTIME_DIR=/tmp/runtime-node
USER node
EXPOSE 2070
HEALTHCHECK --interval=30s --timeout=5s --retries=5 --start-period=30s \
  CMD ["node", "-e", "fetch('http://localhost:2070/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
ENTRYPOINT ["dumb-init", "--", "meeting-worker-entrypoint"]
CMD ["node", "src/index.ts"]
