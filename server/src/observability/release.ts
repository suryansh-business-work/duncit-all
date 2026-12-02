/**
 * The release this process is running: the git commit the deploy workflow
 * built it from, written into server.env as `RELEASE_SHA=<sha>`.
 *
 * Read on every call rather than captured once, so a test (or a hot env
 * reload) sees the value it set. Anything that is not a plain git sha reads as
 * 'unknown': the value goes out on the public /health report and into every
 * OTel resource, so a stray string must never ride along with it.
 *
 * Kept free of imports on purpose — tracing.ts loads it with `node -r` before
 * anything else in the process exists.
 */
const GIT_SHA = /^[0-9a-f]{7,40}$/;

export const UNKNOWN_RELEASE = 'unknown';

export function currentRelease(): string {
  const raw = (process.env.RELEASE_SHA ?? '').trim().toLowerCase();
  return GIT_SHA.test(raw) ? raw : UNKNOWN_RELEASE;
}

/** The OTel resource attributes every exporter (logs, traces) shares. */
export function otelResourceAttributes(): Record<string, string> {
  const release = currentRelease();
  return {
    'service.name': process.env.OTEL_SERVICE_NAME || 'duncit-server',
    'service.version': release,
    'deployment.environment': process.env.APP_ENV ?? process.env.NODE_ENV ?? 'production',
    // SigNoz filters on resource attributes; this one names the deploy itself.
    'deployment.release': release,
  };
}
