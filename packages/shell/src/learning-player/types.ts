import type { ErrorLike } from '@apollo/client';
import type { Tutorial, TutorialAudioVersion, TutorialPage } from '@duncit/gql-types';
import type { TutorialLanguageCode } from '@duncit/utils';

/**
 * A named point in a Learning (`Tutorial.chapters`). Typed here until
 * @duncit/gql-types is regenerated from the server that adds the field.
 */
export interface LearningChapter {
  start_sec: number;
  title: string;
}

/** A lower-quality copy of a video (`Tutorial.renditions`), best first. Hand-typed until the schema is generated. */
export interface LearningRendition {
  /** "1080p". */
  label: string;
  height: number;
  url: string;
  size_bytes: number;
}

/** The other-language recording of one video (`Tutorial.language_versions`): its own row, timeline and chapters. */
export interface LearningLanguageVersion {
  id: string;
  language: TutorialLanguageCode;
  title: string;
  /** Asked for by a page that shows its own heading; left out by the others. */
  description?: string;
  playlist?: string | null;
  video_url: string;
  thumbnail_url: string;
  duration_sec: number;
  chapters: readonly LearningChapter[];
  renditions: readonly LearningRendition[];
}

/** What the viewer has watched of one video (`Tutorial.my_progress`). */
export interface LearningMyProgress {
  position_sec: number;
  watched_pct: number;
  completed: boolean;
  watch_seconds: number;
  last_watched_at?: string | null;
}

/**
 * One Learning, as the player and the playlist draw it. The optional fields
 * are only there where the query asks for them (older consoles do not).
 */
export type LearningVideo = Pick<
  Tutorial,
  'id' | 'title' | 'description' | 'language' | 'video_url' | 'thumbnail_url' | 'duration_sec' | 'watched_by_me'
> & {
  audio_versions: Pick<TutorialAudioVersion, 'language' | 'video_url'>[];
  chapters?: readonly LearningChapter[] | null;
  renditions?: readonly LearningRendition[] | null;
  language_versions?: readonly LearningLanguageVersion[] | null;
  my_progress?: LearningMyProgress | null;
  pair_key?: string | null;
  size_bytes?: number | null;
};

/** One page of Learnings, whichever list it came from. */
export type LearningVideoPage<T extends LearningVideo = LearningVideo> = Pick<TutorialPage, 'page' | 'has_more'> & { rows: T[] };

/** A list of Learnings as `useLearningPages` hands it to `LearningWatch`. */
export interface LearningList<T extends LearningVideo = LearningVideo> {
  rows: readonly T[];
  /** True only until the first page arrives. */
  loading: boolean;
  error?: ErrorLike;
  retry: () => void;
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => void;
}
