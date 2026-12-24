import { VideoCaptionModel } from '@modules/content/videoCaption/videoCaption.model';
import { ttlCache } from '@utils/ttlCache';
import { videoKey } from '../learning.constants';
import { STAFF_LEARNING_PORTALS } from '../tutorial.audience';
import { TutorialModel, type TutorialLanguage } from '../tutorial.model';
import { INDEX_CHUNK, INDEX_TTL_MS } from './learningAsk.constants';
import { buildWindows, type AskWindow } from './learningAsk.text';

/**
 * What Ask AI can read: the saved subtitles of every published staff Learning,
 * cut into windows, one entry per VIDEO (the English and Hindi recordings of a
 * pair are one video). It holds every portal's videos and no person: who may
 * read which is decided per question (learningAsk.retrieve), never here.
 *
 * A subtitle track made for an older upload of the video is stale and left out,
 * and a recording without a ready track has nothing to be asked about.
 */

export interface AskRow {
  id: string;
  /** The language the recording is spoken in. */
  language: TutorialLanguage;
  title: string;
  /** Windows by the track's language; each is on THIS recording's timeline. */
  windows: Partial<Record<TutorialLanguage, AskWindow[]>>;
}

export interface AskVideo {
  key: string;
  portal: string;
  playlist: string;
  rows: AskRow[];
}

/** A published staff Learning as read for the index: the query keeps only ones filed under a staff portal. */
interface LearningDoc {
  _id: unknown;
  title: string;
  description: string;
  language: TutorialLanguage;
  portal: string;
  playlist: string;
  pair_key?: string | null;
  video_url: string;
}

interface CaptionDoc {
  owner_id: string;
  language: TutorialLanguage;
  video_url: string;
  cues: { start_ms: number; text: string }[];
}

/** The title and description as a window of their own, so a question about a topic finds its video. */
const headline = (doc: LearningDoc): AskWindow => ({ start_sec: 0, text: [doc.title, doc.description].filter(Boolean).join('. ') });

const readStaffLearnings = (): Promise<LearningDoc[]> =>
  TutorialModel.find({ status: 'PUBLISHED', audience: 'STAFF', portal: { $in: [...STAFF_LEARNING_PORTALS] } })
    .sort({ portal: 1, playlist: 1, sort_order: 1, created_at: -1, _id: 1 })
    .select('title description language portal playlist pair_key video_url')
    .lean<LearningDoc[]>();

/** The ready tracks of these recordings. */
const readTracks = (ids: string[]): Promise<CaptionDoc[]> =>
  VideoCaptionModel.find({ owner_kind: 'TUTORIAL', owner_id: { $in: ids }, status: 'READY' })
    .select('owner_id language video_url cues')
    .lean<CaptionDoc[]>();

/**
 * One recording with what can be asked of it, or null when it has nothing.
 * Subtitles made for another upload of the video would answer with what it used
 * to say; a track saved with no upload noted is kept.
 */
function rowOf(doc: LearningDoc, tracks: readonly CaptionDoc[]): AskRow | null {
  const windows: AskRow['windows'] = {};
  for (const track of tracks) {
    if (track.video_url && track.video_url !== doc.video_url) continue;
    const built = buildWindows(track.cues);
    if (built.length > 0) windows[track.language] = [headline(doc), ...built];
  }
  return Object.keys(windows).length > 0 ? { id: String(doc._id), language: doc.language, title: doc.title, windows } : null;
}

/** The recordings that can be asked about, their captions read a slice at a time so memory stays flat. */
async function readRows(docs: readonly LearningDoc[]): Promise<{ doc: LearningDoc; row: AskRow }[]> {
  const found: { doc: LearningDoc; row: AskRow }[] = [];
  for (let from = 0; from < docs.length; from += INDEX_CHUNK) {
    const slice = docs.slice(from, from + INDEX_CHUNK);
    const tracks = await readTracks(slice.map((doc) => String(doc._id)));
    for (const doc of slice) {
      const row = rowOf(
        doc,
        tracks.filter((track) => track.owner_id === String(doc._id))
      );
      if (row) found.push({ doc, row });
    }
  }
  return found;
}

async function loadIndex(): Promise<AskVideo[]> {
  const videos = new Map<string, AskVideo>();
  for (const { doc, row } of await readRows(await readStaffLearnings())) {
    const key = videoKey(doc);
    const video = videos.get(key) ?? { key, portal: doc.portal, playlist: doc.playlist, rows: [] };
    video.rows.push(row);
    videos.set(key, video);
  }
  return [...videos.values()];
}

const cache = ttlCache<AskVideo[]>(INDEX_TTL_MS, 1);
const CACHE_KEY = 'staff-learnings';

/** Every staff video that can be asked about; read once and reused for a few minutes. */
export const askIndex = (): Promise<AskVideo[]> => cache.get(CACHE_KEY, loadIndex);

/** Forget what was read, so the next question reads the captions again. */
export const forgetAskIndex = (): void => cache.forget(CACHE_KEY);
