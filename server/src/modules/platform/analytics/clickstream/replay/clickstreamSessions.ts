import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { AppEventModel } from '../../appEvent.model';
import { AppSessionModel, type IAppSession } from '../../appSession.model';
import { scopePeriod, sessionMatch } from '../../product/product.filter';
import { toClickstreamEvent } from '../analytics/clickstreamActivity';
import { pageOf, type ClickstreamScope } from '../analytics/clickstreamFilter';
import { registeredEvent } from '../clickstream.registry';
import { clickstreamBlobLink } from '../storage/clickstreamBlobs';
import { RecordingModel, ReplayChunkModel } from './clickstreamReplay.model';

/**
 * Sessions & Recordings: the session list, one session's timeline with its
 * markers, its replay (chunk links in order, with how complete it is), and
 * screen recordings. Links to files are signed for ten minutes and handed out
 * only after the caller's permission was checked and their look audited.
 */

const TIMELINE_LIMIT = 2_000;
const notFound = (what: string) => new GraphQLError(`That ${what} does not exist or has passed its retention.`, { extensions: { code: 'NOT_FOUND' } });

export interface SessionFlags {
  has_replay?: boolean | null;
  has_recording?: boolean | null;
  has_errors?: boolean | null;
  has_frustration?: boolean | null;
}

function sessionRow(session: IAppSession, replayed: ReadonlySet<string>, recorded: ReadonlySet<string>) {
  return {
    session_id: session.session_id,
    user_id: session.user_id ? String(session.user_id) : null,
    platform: session.platform,
    app_version: session.app_version,
    device_type: session.device_type,
    started_at: session.started_at.toISOString(),
    ended_at: session.ended_at.toISOString(),
    duration_ms: session.duration_ms,
    events: session.events,
    screen_views: session.screen_views,
    errors: session.error_count ?? 0,
    frustrations: session.frustration_count ?? 0,
    entry_screen: session.entry_screen,
    exit_screen: session.exit_screen,
    has_replay: replayed.has(session.session_id),
    has_recording: recorded.has(session.session_id),
  };
}

export async function listSessions(scope: ClickstreamScope, flags: SessionFlags, page?: number | null, pageSize?: number | null) {
  const { size, index, skip } = pageOf(page, pageSize);
  const match: Record<string, unknown> = { ...sessionMatch(scope.product) };
  if (scope.input.user_id && Types.ObjectId.isValid(scope.input.user_id)) match.user_id = new Types.ObjectId(scope.input.user_id);
  if (scope.input.session_id) match.session_id = scope.input.session_id;
  if (flags.has_errors) match.error_count = { $gt: 0 };
  if (flags.has_frustration) match.frustration_count = { $gt: 0 };
  if (flags.has_replay || flags.has_recording) {
    const ids = flags.has_replay
      ? await ReplayChunkModel.distinct('session_id', { created_at: { $gte: scope.product.window.from } })
      : await RecordingModel.distinct('session_id', { created_at: { $gte: scope.product.window.from } });
    match.session_id = { $in: ids.slice(0, 5_000) };
  }
  const [sessions, total] = await Promise.all([
    AppSessionModel.find(match).sort({ started_at: -1 }).skip(skip).limit(size).lean<IAppSession[]>(),
    AppSessionModel.countDocuments(match),
  ]);
  const ids = sessions.map((session) => session.session_id);
  const [replayed, recorded] = await Promise.all([
    ReplayChunkModel.distinct('session_id', { session_id: { $in: ids } }),
    RecordingModel.distinct('session_id', { session_id: { $in: ids } }),
  ]);
  return {
    period: scopePeriod(scope.product),
    page: index,
    page_size: size,
    total,
    sessions: sessions.map((session) => sessionRow(session, new Set(replayed), new Set(recorded))),
  };
}

const MARKERS: Readonly<Record<string, string>> = { ERROR: 'ERROR', PERFORMANCE: 'PERFORMANCE', FRUSTRATION: 'FRUSTRATION' };

function markerOf(eventName: string): string | null {
  if (eventName === 'network_failure') return 'NETWORK';
  const entry = registeredEvent(eventName);
  if (entry.dataClass === 'ERROR') return 'ERROR';
  return MARKERS[entry.category] ?? null;
}

/** Missing sequence numbers: events the device numbered but the server never received (or dropped). */
export function sequenceGaps(sequences: readonly number[]): { missing: number; ranges: { from: number; to: number }[] } {
  const sorted = [...new Set(sequences)].sort((a, b) => a - b);
  const ranges: { from: number; to: number }[] = [];
  let missing = 0;
  for (let index = 1; index < sorted.length; index += 1) {
    const gap = sorted[index] - sorted[index - 1] - 1;
    if (gap > 0) {
      missing += gap;
      if (ranges.length < 50) ranges.push({ from: sorted[index - 1] + 1, to: sorted[index] - 1 });
    }
  }
  return { missing, ranges };
}

export async function sessionTimeline(sessionId: string) {
  const session = await AppSessionModel.findOne({ session_id: sessionId }).lean<IAppSession>();
  if (!session) throw notFound('session');
  const events = await AppEventModel.find({ session_id: sessionId }).sort({ occurred_at: 1 }).limit(TIMELINE_LIMIT).lean();
  const rows = events.map((event) => ({ ...toClickstreamEvent(event), marker: markerOf(event.event_name) }));
  const sequences = rows.map((row) => row.sequence).filter((value): value is number => typeof value === 'number');
  const gaps = sequenceGaps(sequences);
  const first = events[0]?.micro as Record<string, unknown> | undefined;
  return {
    session: sessionRow(session, new Set(), new Set()),
    metadata: {
      device_model: typeof first?.device_model === 'string' ? first.device_model : '',
      browser: typeof first?.browser === 'string' ? first.browser : '',
      os_version: events[0]?.os_version ?? '',
      viewport: first?.viewport_w ? `${String(first.viewport_w)}×${String(first.viewport_h ?? '')}` : '',
      network_type: typeof first?.network_type === 'string' ? first.network_type : '',
    },
    truncated: events.length >= TIMELINE_LIMIT,
    sequence_gaps: gaps.missing,
    gap_ranges: gaps.ranges,
    events: rows,
  };
}

/** How faithfully a replay can redraw the session: never pixel-perfect. */
function fidelityOf(kinds: readonly string[]): 'DOM_RECONSTRUCTION' | 'WIREFRAME' | 'EVENTS_ONLY' {
  if (kinds.includes('DOM')) return 'DOM_RECONSTRUCTION';
  return kinds.length > 0 ? 'WIREFRAME' : 'EVENTS_ONLY';
}

/**
 * The replay of a session: its chunks in order with ten-minute links, and how
 * complete it is — what share of the session's time the chunks cover, and
 * which chunk numbers are missing. Never claims pixel accuracy: DOM replays
 * redraw the page from its sanitized structure, app replays redraw a wireframe.
 */
export async function sessionReplay(sessionId: string) {
  const timeline = await sessionTimeline(sessionId);
  const chunks = await ReplayChunkModel.find({ session_id: sessionId }).sort({ kind: 1, seq: 1 }).lean();
  const links = await Promise.all(chunks.map((chunk) => clickstreamBlobLink(chunk.file)));
  const covered = chunks.reduce((sum, chunk) => sum + Math.max(0, chunk.ended_at.getTime() - chunk.started_at.getTime()), 0);
  const duration = Math.max(1, timeline.session.duration_ms);
  const seqGaps = sequenceGaps(chunks.map((chunk) => chunk.seq));
  const kinds = [...new Set(chunks.map((chunk) => chunk.kind))];
  return {
    ...timeline,
    replay_kind: kinds[0] ?? null,
    fidelity: fidelityOf(kinds),
    completeness: chunks.length ? Math.min(1, Math.round((covered / duration) * 100) / 100) : 0,
    missing_chunks: seqGaps.missing,
    chunks: chunks.map((chunk, at) => ({
      seq: chunk.seq,
      kind: chunk.kind,
      screen: chunk.screen,
      started_at: chunk.started_at.toISOString(),
      ended_at: chunk.ended_at.toISOString(),
      event_count: chunk.event_count,
      bytes: chunk.bytes,
      url: links[at].url,
      expires_at: links[at].expiresAt.toISOString(),
    })),
  };
}

export async function listRecordings(scope: ClickstreamScope, page?: number | null, pageSize?: number | null) {
  const { size, index, skip } = pageOf(page, pageSize);
  const match: Record<string, unknown> = { created_at: { $gte: scope.product.window.from, $lt: scope.product.window.to } };
  if (scope.product.platform) match.platform = scope.product.platform;
  if (scope.input.user_id && Types.ObjectId.isValid(scope.input.user_id)) match.user_id = new Types.ObjectId(scope.input.user_id);
  if (scope.input.session_id) match.session_id = scope.input.session_id;
  if (scope.input.screen_name) match.screen = scope.input.screen_name;
  const [rows, total] = await Promise.all([
    RecordingModel.find(match).sort({ created_at: -1 }).skip(skip).limit(size).select('-files').lean(),
    RecordingModel.countDocuments(match),
  ]);
  return {
    page: index,
    page_size: size,
    total,
    recordings: rows.map((row) => ({
      id: String(row._id),
      session_id: row.session_id,
      user_id: row.user_id ? String(row.user_id) : null,
      platform: row.platform,
      screen: row.screen,
      started_at: row.started_at.toISOString(),
      ended_at: row.ended_at.toISOString(),
      frames: row.frames,
      bytes: row.bytes,
      fps: row.fps,
      status: row.status,
      stop_reason: row.stop_reason,
      trigger: row.trigger,
    })),
  };
}

export async function getRecording(id: string) {
  const row = Types.ObjectId.isValid(id) ? await RecordingModel.findById(id).lean() : null;
  if (!row) throw notFound('recording');
  const files = await Promise.all(row.files.map(async (file) => ({ ...file, ...(await clickstreamBlobLink(file.name)) })));
  return {
    id: String(row._id),
    session_id: row.session_id,
    platform: row.platform,
    screen: row.screen,
    fps: row.fps,
    width: row.width,
    height: row.height,
    started_at: row.started_at.toISOString(),
    ended_at: row.ended_at.toISOString(),
    frames: row.frames,
    bytes: row.bytes,
    status: row.status,
    stop_reason: row.stop_reason,
    files: files.map((file) => ({ seq: file.seq, frames: file.frames, bytes: file.bytes, from_ms: file.from_ms, to_ms: file.to_ms, url: file.url, expires_at: file.expiresAt.toISOString() })),
  };
}

/** A sanitized report of one session — metadata and the event timeline, no file links, no content. */
export async function sessionReport(sessionId: string): Promise<string> {
  const timeline = await sessionTimeline(sessionId);
  return JSON.stringify(
    {
      format: 'duncit.clickstream.session-report',
      generated_at: new Date().toISOString(),
      session: { ...timeline.session, user_id: timeline.session.user_id ? 'present (withheld)' : null },
      metadata: timeline.metadata,
      sequence_gaps: timeline.sequence_gaps,
      events: timeline.events.map(({ user_id: _user, properties_json: _properties, ...event }) => event),
    },
    null,
    2
  );
}
