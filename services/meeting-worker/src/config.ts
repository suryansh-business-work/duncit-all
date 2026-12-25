import path from 'node:path';
import { z } from 'zod';

export interface WorkerConfig {
  port: number;
  /** Shared with the API server and nothing else. */
  secret: string;
  workDir: string;
  maxSessions: number;
  /** The saved Chromium profile that holds the notetaker's Google sign-in. */
  profileDir: string;
  minFreeMb: number;
  sessionTtlHours: number;
  chromium: string;
  chromiumSandbox: boolean;
  ffmpeg: string;
  pactl: string;
}

/** One saved profile can hold one browser, so one call at a time. */
const PROFILE_BROWSERS = 1;
const MIN_SECRET = 32;
const SECRET_RULE = `must be at least ${MIN_SECRET} characters`;

const schema = z.object({
  MEETING_WORKER_SECRET: z.string({ error: SECRET_RULE }).trim().min(MIN_SECRET, SECRET_RULE),
  PORT: z.coerce.number().int().min(1).max(65_535).default(2070),
  WORK_DIR: z.string().default('/work'),
  PROFILE_DIR: z.string().default('/profile'),
  MAX_SESSIONS: z.coerce.number().int().min(1).max(16).default(1),
  MIN_FREE_MB: z.coerce.number().int().min(0).default(2048),
  SESSION_TTL_HOURS: z.coerce.number().positive().max(168).default(6),
  CHROMIUM_PATH: z.string().default('/usr/bin/chromium'),
  CHROMIUM_SANDBOX: z.enum(['true', 'false']).default('true'),
  FFMPEG_PATH: z.string().default('ffmpeg'),
  PACTL_PATH: z.string().default('pactl'),
});

/** Blank values count as unset, so `PORT=` in an env file means the default. */
function present(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => Boolean(entry[1]?.trim())));
}

/** Reads the environment once, and refuses to start without a real shared secret. */
export function readConfig(env: NodeJS.ProcessEnv): WorkerConfig {
  const parsed = schema.safeParse(present(env));
  if (!parsed.success) {
    // Which setting and why, never its value: one of them is the secret.
    const where = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid configuration: ${where.join('; ')}`);
  }
  const value = parsed.data;
  return {
    port: value.PORT,
    secret: value.MEETING_WORKER_SECRET,
    workDir: path.resolve(value.WORK_DIR),
    maxSessions: Math.min(value.MAX_SESSIONS, PROFILE_BROWSERS),
    profileDir: path.resolve(value.PROFILE_DIR),
    minFreeMb: value.MIN_FREE_MB,
    sessionTtlHours: value.SESSION_TTL_HOURS,
    chromium: value.CHROMIUM_PATH,
    chromiumSandbox: value.CHROMIUM_SANDBOX === 'true',
    ffmpeg: value.FFMPEG_PATH,
    pactl: value.PACTL_PATH,
  };
}
