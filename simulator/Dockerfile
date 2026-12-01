# The App Web Simulator worker. One image, two containers (SIMULATOR_ROLE):
# `browser` opens real browsers and records them, `render` draws finished videos.
# Build context is the repo root: the video composition lives with the Tech portal.

# --- composition ---
FROM node:24-bookworm-slim AS composition
WORKDIR /repo/simulator
COPY simulator/package.json simulator/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY simulator/src ./src
COPY portals/tech/src/pages/app-web-simulator/composition ./composition
ENV SIMULATOR_COMPOSITION_ENTRY=/repo/simulator/composition/remotion/index.ts
ENV SIMULATOR_COMPOSITION_DIR=/repo/simulator/composition-bundle
RUN node src/render/bundle.ts

# --- runner ---
FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg dumb-init ca-certificates fonts-noto-core fonts-noto-color-emoji \
    && rm -rf /var/lib/apt/lists/*
COPY simulator/package.json simulator/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
    && npx playwright-core install --with-deps chromium firefox webkit \
    && rm -rf /var/lib/apt/lists/* /root/.npm
# The headless Chromium Playwright ships is the one Remotion renders with: no second download at run time.
RUN ln -s "$(find /ms-playwright -type f \( -name chrome-headless-shell -o -name headless_shell \) | head -n 1)" /usr/local/bin/render-browser \
    && test -x /usr/local/bin/render-browser
COPY simulator/src ./src
COPY --from=composition /repo/simulator/composition-bundle ./composition
ENV SIMULATOR_COMPOSITION_DIR=/app/composition
ENV SIMULATOR_RENDER_BROWSER=/usr/local/bin/render-browser
ENV SIMULATOR_WORK_DIR=/work
ENV PORT=2060
RUN mkdir -p /work && chown node:node /work
USER node
EXPOSE 2060
HEALTHCHECK --interval=30s --timeout=5s --retries=5 --start-period=20s \
  CMD ["node", "-e", "fetch('http://localhost:2060/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "src/index.ts"]
