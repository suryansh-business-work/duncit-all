import { gzipSync } from 'node:zlib';
import { Types } from 'mongoose';
import { z } from 'zod';
import type { GraphQLContext } from '@context';
import { ttlCache } from '@utils/ttlCache';
import { effectiveFromState, isClickstreamPlatform, segmentsOf } from '../config/clickstreamConfig.effective';
import { screenMatches, type EffectiveConfig } from '../config/clickstreamConfig.resolve';
import { getConfigState, type ConfigState } from '../config/clickstreamConfig.store';
import { saveClickstreamBlob } from '../storage/clickstreamBlobs';
import { RecordingModel, type IRecording } from './clickstreamReplay.model';

/**
 * Screen-recording frames from the apps (spec §7) — off by default, and even
 * when on, recorded only on a screen a rule names as safe to record (an
 * allowlist: a screen that cannot be masked reliably is never on it), never on
 * an excluded one, with the person's consent, inside every limit: frames per
 * second, length, size, recordings per person and per day, and the storage
 * quota. The first limit crossed stops the recording and tells the app to stop.
 */

const MB = 1_048_576;
const DAY_MS = 24 * 3_600_000;

export const recordingBatchInput = z
  .object({
    recording_key: z.string().trim().min(8).max(80),
    session_id: z.string().trim().min(1).max(120),
    platform: z.string().trim().max(20),
    app_version: z.string().trim().max(40).default(''),
    screen: z.string().trim().min(1).max(120),
    seq: z.number().int().min(0).max(10_000),
    fps: z.number().int().min(1).max(5),
    width: z.number().int().min(1).max(4_000),
    height: z.number().int().min(1).max(8_000),
    started_at: z.string().datetime({ offset: true }),
    trigger: z.enum(['SAMPLED', 'ERROR', 'AUTHORIZED_USER']).default('SAMPLED'),
    final: z.boolean().default(false),
    frames: z.array(z.object({ t_ms: z.number().int().min(0).max(3_600_000), data_b64: z.string().min(10).max(2_000_000) })).min(1).max(300),
  })
  .strict();

export type RecordingBatchInput = z.infer<typeof recordingBatchInput>;

export type RecordingRefusal = 'NO_CONSENT' | 'SWITCHED_OFF' | 'SCREEN_NOT_ALLOWED' | 'USER_LIMIT' | 'DAILY_LIMIT' | 'QUOTA' | 'TOO_LARGE' | 'TOO_LONG' | 'INVALID';

export interface RecordingAnswer {
  stored: boolean;
  /** The app stops recording when this is true. */
  stop: boolean;
  reason: RecordingRefusal | null;
}

const quota = ttlCache<number>(60_000, 2);

export async function recordingBytes(): Promise<number> {
  return quota.get('recordings', async () => {
    const [row] = await RecordingModel.aggregate<{ bytes: number }>([{ $group: { _id: null, bytes: { $sum: '$bytes' } } }]);
    return row?.bytes ?? 0;
  });
}

/** Recording happens only on screens a rule explicitly allows — never by default. */
function screenMayRecord(effective: EffectiveConfig, screen: string): boolean {
  if (effective.excluded_screens.some((pattern) => screenMatches(pattern, screen))) return false;
  const rules = effective.screen_rules.filter((rule) => screenMatches(rule.screen, screen));
  return rules.length > 0 && rules.every((rule) => !rule.all_off) && rules.some((rule) => rule.record);
}

async function underDailyLimits(state: ConfigState, deviceId: string, userId: string | null): Promise<RecordingRefusal | null> {
  const since = new Date(Date.now() - DAY_MS);
  const own = userId ? { user_id: new Types.ObjectId(userId) } : { device_id: deviceId };
  const [mine, all] = await Promise.all([
    RecordingModel.countDocuments({ ...own, created_at: { $gte: since } }),
    RecordingModel.countDocuments({ created_at: { $gte: since } }),
  ]);
  if (mine >= state.recording.max_per_user_day) return 'USER_LIMIT';
  if (all >= state.recording.max_per_day) return 'DAILY_LIMIT';
  return null;
}

const refuse = (reason: RecordingRefusal): RecordingAnswer => ({ stored: false, stop: true, reason });

async function gate(ctx: GraphQLContext, input: RecordingBatchInput, state: ConfigState, existing: IRecording | null): Promise<RecordingRefusal | null> {
  if (!ctx.consent.analytics) return 'NO_CONSENT';
  if (!isClickstreamPlatform(input.platform)) return 'INVALID';
  const effective = effectiveFromState(state, { platform: input.platform, app_version: input.app_version, user_id: ctx.user?.id ?? null, segments: segmentsOf(ctx.user ?? null) });
  if (!effective.enabled || !effective.features.screen_recording) return 'SWITCHED_OFF';
  if (!screenMayRecord(effective, input.screen)) return 'SCREEN_NOT_ALLOWED';
  if (!existing) {
    const limited = await underDailyLimits(state, ctx.device_id ?? '', ctx.user?.id ?? null);
    if (limited) return limited;
  }
  if ((await recordingBytes()) >= state.quotas.max_recording_mb * MB) return 'QUOTA';
  const last = Math.max(...input.frames.map((frame) => frame.t_ms));
  if (last > state.recording.max_duration_seconds * 1000) return 'TOO_LONG';
  return null;
}

export async function ingestRecordingBatch(ctx: GraphQLContext, input: RecordingBatchInput): Promise<RecordingAnswer> {
  const deviceId = ctx.device_id ?? (ctx.user ? `user:${ctx.user.id}` : '');
  if (!deviceId) return refuse('INVALID');
  const state = await getConfigState();
  const existing = await RecordingModel.findOne({ device_id: deviceId, recording_key: input.recording_key });
  if (existing?.status === 'STOPPED_LIMIT') return refuse('TOO_LARGE');
  if (existing?.files.some((file) => file.seq === input.seq)) return { stored: true, stop: input.final, reason: null };
  const refusal = await gate(ctx, input, state, existing);
  if (refusal) {
    if (existing) await RecordingModel.updateOne({ _id: existing._id }, { $set: { status: 'STOPPED_LIMIT', stop_reason: refusal } });
    return refuse(refusal);
  }
  const gz = gzipSync(Buffer.from(JSON.stringify(input.frames)));
  if (gz.length > state.recording.upload_max_bytes || (existing?.bytes ?? 0) + gz.length > state.recording.max_bytes) {
    if (existing) await RecordingModel.updateOne({ _id: existing._id }, { $set: { status: 'STOPPED_LIMIT', stop_reason: 'TOO_LARGE' } });
    return refuse('TOO_LARGE');
  }
  const blob = await saveClickstreamBlob('recording.json.gz', gz);
  const times = input.frames.map((frame) => frame.t_ms);
  const started = new Date(input.started_at);
  const file = { seq: input.seq, name: blob.name, frames: input.frames.length, bytes: blob.bytes, from_ms: Math.min(...times), to_ms: Math.max(...times) };
  await RecordingModel.updateOne(
    { device_id: deviceId, recording_key: input.recording_key },
    {
      $setOnInsert: {
        session_id: input.session_id, platform: input.platform, app_version: input.app_version, screen: input.screen,
        user_id: ctx.user?.id && Types.ObjectId.isValid(ctx.user.id) ? new Types.ObjectId(ctx.user.id) : null,
        fps: input.fps, width: input.width, height: input.height, started_at: started, trigger: input.trigger,
      },
      $push: { files: file },
      $inc: { frames: input.frames.length, bytes: blob.bytes },
      $max: { ended_at: new Date(started.getTime() + file.to_ms) },
      $set: { status: input.final ? 'COMPLETE' : 'RECORDING' },
    },
    { upsert: true }
  );
  return { stored: true, stop: input.final, reason: null };
}
