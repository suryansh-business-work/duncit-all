import path from 'node:path';

/** What this container is for. One image, two jobs, never both in one process. */
export type WorkerRole = 'browser' | 'render';

export interface WorkerConfig {
  role: WorkerRole;
  port: number;
  /** Shared with the API server and nothing else. */
  secret: string;
  workDir: string;
  maxSessions: number;
  ffmpeg: string;
  ffprobe: string;
  /** Lets a LOCAL application resolve to a private address. Never set in the two stacks. */
  allowPrivateNetwork: boolean;
  /** A browser installed on the machine ('msedge', 'chrome'); empty uses Playwright's own. */
  chromiumChannel: string;
  chromiumSandbox: boolean;
  /** The bundled Remotion composition (src/render/bundle.ts writes it at image build). */
  compositionDir: string;
  /** The headless Chromium Remotion renders with; empty lets Remotion find one. */
  renderBrowser: string;
}

const MIN_SECRET = 32;

function positive(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/** Reads the environment once, and refuses to start without a real shared secret. */
export function readConfig(env: NodeJS.ProcessEnv): WorkerConfig {
  const secret = (env.SIMULATOR_SECRET ?? '').trim();
  if (secret.length < MIN_SECRET) throw new Error(`SIMULATOR_SECRET must be at least ${MIN_SECRET} characters`);
  return {
    role: env.SIMULATOR_ROLE === 'render' ? 'render' : 'browser',
    port: positive(env.PORT, 2060),
    secret,
    workDir: path.resolve(env.SIMULATOR_WORK_DIR || '/work'),
    maxSessions: positive(env.SIMULATOR_MAX_SESSIONS, 2),
    ffmpeg: env.FFMPEG_PATH || 'ffmpeg',
    ffprobe: env.FFPROBE_PATH || 'ffprobe',
    allowPrivateNetwork: env.SIMULATOR_ALLOW_PRIVATE_NETWORK === 'true',
    chromiumChannel: env.SIMULATOR_CHROMIUM_CHANNEL ?? '',
    chromiumSandbox: env.SIMULATOR_CHROMIUM_SANDBOX !== 'false',
    compositionDir: path.resolve(env.SIMULATOR_COMPOSITION_DIR || '/app/composition'),
    renderBrowser: env.SIMULATOR_RENDER_BROWSER ?? '',
  };
}
