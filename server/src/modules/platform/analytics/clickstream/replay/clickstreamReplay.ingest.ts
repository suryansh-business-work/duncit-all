import { gunzipSync, gzipSync } from 'node:zlib';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { ttlCache } from '@utils/ttlCache';
import { redactText } from '../../analytics.privacy';
import { effectiveFromState, isClickstreamPlatform, segmentsOf } from '../config/clickstreamConfig.effective';
import { screenMatches, type EffectiveConfig } from '../config/clickstreamConfig.resolve';
import { getConfigState } from '../config/clickstreamConfig.store';
import { inSample } from '../ingest/sampling';
import { saveClickstreamBlob } from '../storage/clickstreamBlobs';
import { ReplayChunkModel, REPLAY_KINDS, type ReplayKind } from './clickstreamReplay.model';

/**
 * Replay chunks from the apps. Stored only when every gate agrees: the
 * person's analytics consent, the switch for that kind of capture in their
 * effective config, the screen neither excluded nor switched off, the session
 * inside the replay sample, and the replay storage quota not spent. The text
 * inside a chunk is redacted again here — the apps mask inputs before
 * sending, this catches what an old build or a bug let through.
 */

const MAX_CHUNK_BYTES = 512_000;
const QUOTA_CACHE_MS = 60_000;
const MB = 1_048_576;

export const replayChunkInput = z
  .object({
    session_id: z.string().trim().min(1).max(120),
    seq: z.number().int().min(0).max(100_000),
    kind: z.enum(REPLAY_KINDS),
    platform: z.string().trim().max(20),
    app_version: z.string().trim().max(40).default(''),
    screen: z.string().trim().max(120).default(''),
    started_at: z.string().datetime({ offset: true }),
    ended_at: z.string().datetime({ offset: true }),
    event_count: z.number().int().min(0).max(100_000).default(0),
    /** The chunk as JSON text, or gzipped and base64'd (mWeb compresses on the device). */
    data: z.string().max(MAX_CHUNK_BYTES * 2).optional(),
    data_gzip_b64: z.string().max(MAX_CHUNK_BYTES * 2).optional(),
  })
  .strict()
  .refine((input) => Boolean(input.data) !== Boolean(input.data_gzip_b64), { message: 'Send data or data_gzip_b64, not both' });

export type ReplayChunkInput = z.infer<typeof replayChunkInput>;

export type ReplayRefusal = 'NO_CONSENT' | 'SWITCHED_OFF' | 'EXCLUDED_SCREEN' | 'NOT_SAMPLED' | 'QUOTA' | 'TOO_LARGE' | 'INVALID';

const FEATURE_OF: Readonly<Record<ReplayKind, string>> = { DOM: 'session_replay', UI_STATE: 'ui_state_delta', SNAPSHOT: 'ui_snapshots' };

/** Keys whose string values may hold text a person can read; each is redacted again. */
const TEXT_KEYS = new Set(['textContent', 'value', 'text', 'label', 'title', 'placeholder', 'alt']);

/** Walks the chunk and redacts every readable text it holds. Depth-limited, iterative-safe for normal shapes. */
export function redactChunk(value: unknown, depth = 0): unknown {
  if (depth > 60) return null;
  if (Array.isArray(value)) return value.map((item) => redactChunk(item, depth + 1));
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = typeof item === 'string' && TEXT_KEYS.has(key) ? redactText(item, 2_000) : redactChunk(item, depth + 1);
  }
  return out;
}

function screenAllowed(effective: EffectiveConfig, screen: string): boolean {
  if (!screen) return true;
  if (effective.excluded_screens.some((pattern) => screenMatches(pattern, screen))) return false;
  return !effective.screen_rules.some((rule) => screenMatches(rule.screen, screen) && rule.all_off);
}

const quota = ttlCache<number>(QUOTA_CACHE_MS, 2);

/** Bytes every stored replay chunk holds, read at most once a minute. */
export async function replayBytes(): Promise<number> {
  return quota.get('replay', async () => {
    const [row] = await ReplayChunkModel.aggregate<{ bytes: number }>([{ $group: { _id: null, bytes: { $sum: '$bytes' } } }]);
    return row?.bytes ?? 0;
  });
}

function decode(input: ReplayChunkInput): unknown {
  const text = input.data ?? gunzipSync(Buffer.from(input.data_gzip_b64 ?? '', 'base64'), { maxOutputLength: MAX_CHUNK_BYTES * 8 }).toString('utf8');
  return JSON.parse(text);
}

export async function ingestReplayChunk(ctx: GraphQLContext, input: ReplayChunkInput): Promise<{ stored: boolean; reason: ReplayRefusal | null }> {
  if (!ctx.consent.analytics) return { stored: false, reason: 'NO_CONSENT' };
  if (!isClickstreamPlatform(input.platform)) return { stored: false, reason: 'INVALID' };
  const state = await getConfigState();
  const effective = effectiveFromState(state, { platform: input.platform, app_version: input.app_version, user_id: ctx.user?.id ?? null, segments: segmentsOf(ctx.user ?? null) });
  if (!effective.enabled || !effective.features[FEATURE_OF[input.kind]]) return { stored: false, reason: 'SWITCHED_OFF' };
  if (!screenAllowed(effective, input.screen)) return { stored: false, reason: 'EXCLUDED_SCREEN' };
  if (!inSample(input.session_id, effective.replay_sample_rate)) return { stored: false, reason: 'NOT_SAMPLED' };
  if ((await replayBytes()) >= state.quotas.max_replay_mb * MB) return { stored: false, reason: 'QUOTA' };
  let body: unknown;
  try {
    body = redactChunk(decode(input));
  } catch {
    return { stored: false, reason: 'INVALID' };
  }
  const gz = gzipSync(Buffer.from(JSON.stringify(body)));
  if (gz.length > MAX_CHUNK_BYTES) return { stored: false, reason: 'TOO_LARGE' };
  const exists = await ReplayChunkModel.exists({ session_id: input.session_id, kind: input.kind, seq: input.seq });
  if (exists) return { stored: true, reason: null };
  const blob = await saveClickstreamBlob(`replay-${input.kind.toLowerCase()}.json.gz`, gz);
  const deviceId = ctx.device_id ?? (ctx.user ? `user:${ctx.user.id}` : 'unknown');
  await ReplayChunkModel.updateOne(
    { session_id: input.session_id, kind: input.kind, seq: input.seq },
    {
      $setOnInsert: {
        platform: input.platform,
        app_version: input.app_version,
        user_id: ctx.user?.id && Types.ObjectId.isValid(ctx.user.id) ? new Types.ObjectId(ctx.user.id) : null,
        device_id: deviceId,
        screen: input.screen,
        started_at: new Date(input.started_at),
        ended_at: new Date(input.ended_at),
        event_count: input.event_count,
        bytes: blob.bytes,
        file: blob.name,
      },
    },
    { upsert: true }
  );
  return { stored: true, reason: null };
}
