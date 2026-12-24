import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import type { ITutorial, ITutorialTopic } from './tutorial.model';

const iso = (value: Date | string | null | undefined) =>
  value instanceof Date ? value.toISOString() : String(value ?? '');

export interface ViewerFlags {
  liked: ReadonlySet<string>;
  watched: ReadonlySet<string>;
  saved: ReadonlySet<string>;
  /** The viewer's "was this helpful?" answer, by tutorial id. */
  ratings: ReadonlyMap<string, boolean>;
}

const NO_FLAGS: ViewerFlags = { liked: new Set(), watched: new Set(), saved: new Set(), ratings: new Map() };

const count = (value: number | null | undefined) => Math.max(0, value ?? 0);

/** The lower-quality copies of a video, best first. */
export const toRenditionsPub = (renditions: ITutorial['renditions']) =>
  [...(renditions ?? [])]
    .sort((a, b) => b.height - a.height)
    .map(({ label, height, url, size_bytes }) => ({ label, height, url, size_bytes: count(size_bytes) }));

/** A tutorial as GraphQL returns it. The per-viewer flags default to false
 * (the Support table has no viewer). */
export const toTutorialPub = (doc: ITutorial, flags: ViewerFlags = NO_FLAGS) => {
  const id = String(doc._id);
  return {
    id,
    title: doc.title,
    description: doc.description ?? '',
    topic: doc.topic,
    language: doc.language,
    video_url: doc.video_url,
    thumbnail_url: doc.thumbnail_url ?? '',
    duration_sec: doc.duration_sec ?? 0,
    // A version in the video's own language is one an edit left behind: the video itself is that language.
    audio_versions: (doc.audio_versions ?? [])
      .filter((version) => version.language !== doc.language)
      .map(({ language, video_url, duration_sec }) => ({ language, video_url, duration_sec: duration_sec ?? 0 })),
    status: doc.status,
    apps: doc.apps ?? [],
    // A row written before the field is a member video.
    audience: doc.audience ?? 'PUBLIC',
    // A member video can be filed under a staff portal too (Partners training): it then shows in the Learning console as well.
    portal: doc.portal || null,
    playlist: doc.playlist || null,
    chapters: (doc.chapters ?? []).map(({ start_sec, title }) => ({ start_sec, title })),
    pair_key: doc.pair_key || null,
    renditions: toRenditionsPub(doc.renditions),
    size_bytes: count(doc.size_bytes),
    sort_order: doc.sort_order ?? 0,
    like_count: count(doc.like_count),
    comment_count: count(doc.comment_count),
    view_count: count(doc.view_count),
    play_count: count(doc.play_count),
    share_count: count(doc.share_count),
    download_count: count(doc.download_count),
    save_count: count(doc.save_count),
    helpful_count: count(doc.helpful_count),
    not_helpful_count: count(doc.not_helpful_count),
    liked_by_me: flags.liked.has(id),
    watched_by_me: flags.watched.has(id),
    saved_by_me: flags.saved.has(id),
    helpful_by_me: flags.ratings.get(id) ?? null,
    created_at: iso(doc.created_at),
    updated_at: iso(doc.updated_at),
  };
};

export const toTopicPub = (doc: ITutorialTopic) => ({
  id: String(doc._id),
  key: doc.key,
  label: doc.label,
  sort_order: doc.sort_order ?? 0,
  is_active: doc.is_active !== false,
  created_at: iso(doc.created_at),
  updated_at: iso(doc.updated_at),
});

/** A client-supplied id as an ObjectId, or a BAD_USER_INPUT error naming it. */
export function toObjectId(id: string, what: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) {
    throw new GraphQLError(`Invalid ${what}`, { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return new Types.ObjectId(id);
}

export const notFound = (what: string) => new GraphQLError(`${what} not found`, { extensions: { code: 'NOT_FOUND' } });

/** Mongo's duplicate-key error — the unique index won a race. */
export const isDuplicateKey = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000;

/** page ≥ 1, 1 ≤ page_size ≤ max (default `fallback`). */
export function clampPaging(page: number | null | undefined, pageSize: number | null | undefined, fallback: number, max: number) {
  const safePage = Math.max(1, Math.floor(page ?? 1));
  const safeSize = Math.min(max, Math.max(1, Math.floor(pageSize ?? fallback)));
  return { page: safePage, pageSize: safeSize, skip: (safePage - 1) * safeSize };
}
