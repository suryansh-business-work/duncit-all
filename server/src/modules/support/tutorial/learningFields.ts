import type { GraphQLContext } from '@context';
import type { Types } from 'mongoose';
import { loadMany } from '@utils/request-cache';
import { toObjectId, toRenditionsPub } from './tutorial.mappers';
import { TutorialModel, type ITutorial } from './tutorial.model';
import { canWatch } from './tutorial.audience';
import { LearningProgressModel, type ILearningProgress } from './learningProgress.model';
import { toState } from './learningProgress.service';
import type { ProgressState } from './learningBeat';
import { round1 } from './learning.constants';

/**
 * Two fields of Tutorial that depend on who is looking. Each reads through a
 * per-request bucket, so a page of videos costs one query per field however
 * many rows it holds, never one per row.
 */

/** What the output of toTutorialPub carries that these fields need. */
export interface TutorialParent {
  id: string;
  language: string;
  pair_key?: string | null;
  duration_sec?: number;
}

const PAIRS = 'learningPairs';
const PROGRESS = 'learningMyProgress';

type Recording = Pick<ITutorial, '_id' | 'title' | 'description' | 'playlist' | 'language' | 'pair_key' | 'video_url' | 'thumbnail_url' | 'duration_sec' | 'chapters' | 'renditions' | 'audience' | 'portal'>;

/**
 * The other-language recordings of the same video that the viewer may watch:
 * published, of the same pair key, never the video itself and never one in the
 * video's own language. A staff-only recording the viewer may not watch is not
 * listed (it does not exist to them).
 */
export async function languageVersions(ctx: GraphQLContext, parent: TutorialParent) {
  const key = parent.pair_key;
  if (!key) return [];
  const pairs = await loadMany<Recording[]>(ctx, PAIRS, [key], async (keys) => {
    const docs = await TutorialModel.find({ pair_key: { $in: keys }, status: 'PUBLISHED' })
      .select('title description playlist language pair_key video_url thumbnail_url duration_sec chapters renditions audience portal')
      .sort({ sort_order: 1, created_at: 1, _id: 1 })
      .lean<Recording[]>();
    const byKey = new Map<string, Recording[]>();
    for (const doc of docs) byKey.set(doc.pair_key ?? '', [...(byKey.get(doc.pair_key ?? '') ?? []), doc]);
    return byKey;
  });
  const roles = ctx.user?.roles ?? [];
  return (pairs.get(key) ?? [])
    .filter((doc) => String(doc._id) !== parent.id && doc.language !== parent.language && canWatch(doc, roles))
    .map((doc) => ({
      id: String(doc._id),
      language: doc.language,
      title: doc.title,
      description: doc.description ?? '',
      playlist: doc.playlist || null,
      video_url: doc.video_url,
      thumbnail_url: doc.thumbnail_url ?? '',
      duration_sec: doc.duration_sec ?? 0,
      chapters: (doc.chapters ?? []).map(({ start_sec, title }) => ({ start_sec, title })),
      renditions: toRenditionsPub(doc.renditions),
    }));
}

const PAIR = 'pair:';
const SOLO = 'id:';

/** A recording of a video and what the viewer did with it. */
interface Watched {
  id: string;
  pair: string;
  duration: number;
  state: ProgressState | null;
}

/** The recordings behind each key: a pair key's published recordings, or the one video alone. */
async function recordingsOf(viewer: Types.ObjectId, keys: string[]): Promise<Map<string, Watched[]>> {
  const pairs = keys.filter((key) => key.startsWith(PAIR)).map((key) => key.slice(PAIR.length));
  const solos = keys.filter((key) => key.startsWith(SOLO)).map((key) => key.slice(SOLO.length));
  const docs = await TutorialModel.find({ $or: [{ _id: { $in: solos } }, { pair_key: { $in: pairs }, status: 'PUBLISHED' }] })
    .select('pair_key duration_sec')
    .lean<Pick<ITutorial, '_id' | 'pair_key' | 'duration_sec'>[]>();
  const rows = await LearningProgressModel.find({ user_id: viewer, tutorial_id: { $in: docs.map((doc) => doc._id) } }).lean<ILearningProgress[]>();
  const states = new Map(rows.map((row) => [String(row.tutorial_id), toState(row)]));
  const recordings = docs.map((doc) => ({
    id: String(doc._id),
    pair: doc.pair_key ?? '',
    duration: doc.duration_sec ?? 0,
    state: states.get(String(doc._id)) ?? null,
  }));
  return new Map(
    keys.map((key) => [key, recordings.filter((rec) => (key.startsWith(PAIR) ? rec.pair === key.slice(PAIR.length) : rec.id === key.slice(SOLO.length)))])
  );
}

const playedAt = (state: ProgressState) => state.last_watched_at?.getTime() ?? 0;

/**
 * One video's progress for the viewer, whichever language they watched: done
 * when any recording is, the furthest share any reached, the time on all of
 * them, and the place of the recording that was opened (else the latest played).
 */
function combine(own: string, recordings: readonly Watched[]) {
  const played = recordings.flatMap((rec) => (rec.state ? [{ ...rec, state: rec.state }] : []));
  const latest = [...played].sort((a, b) => playedAt(b.state) - playedAt(a.state))[0];
  if (!latest) return null;
  const resume = played.find((rec) => rec.id === own) ?? latest;
  const share = Math.max(...played.map((rec) => (rec.duration > 0 ? Math.min(100, (rec.state.watched_sec / rec.duration) * 100) : 0)));
  return {
    position_sec: resume.state.position_sec,
    watched_pct: round1(share),
    completed: played.some((rec) => rec.state.completed),
    watch_seconds: Math.round(played.reduce((sum, rec) => sum + rec.state.watch_seconds, 0)),
    last_watched_at: latest.state.last_watched_at ? latest.state.last_watched_at.toISOString() : null,
  };
}

/**
 * The signed-in person's progress on the video, English and Hindi together (a
 * video finished in either language is finished); null for a visitor and before
 * they have played it.
 */
export async function myProgress(ctx: GraphQLContext, parent: TutorialParent) {
  if (!ctx.user) return null;
  const viewer = toObjectId(ctx.user.id, 'user');
  const key = parent.pair_key ? `${PAIR}${parent.pair_key}` : `${SOLO}${parent.id}`;
  const found = await loadMany<Watched[]>(ctx, PROGRESS, [key], (keys) => recordingsOf(viewer, keys));
  return combine(parent.id, found.get(key) ?? []);
}
