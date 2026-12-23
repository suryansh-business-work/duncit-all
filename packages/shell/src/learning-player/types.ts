import type { ErrorLike } from '@apollo/client';
import type { Tutorial, TutorialAudioVersion, TutorialPage } from '@duncit/gql-types';

/**
 * A named point in a Learning (`Tutorial.chapters`). Typed here until
 * @duncit/gql-types is regenerated from the server that adds the field.
 */
export interface LearningChapter {
  start_sec: number;
  title: string;
}

/** One Learning, as the player and the playlist draw it. `chapters` only where the query asks for them. */
export type LearningVideo = Pick<
  Tutorial,
  'id' | 'title' | 'description' | 'language' | 'video_url' | 'thumbnail_url' | 'duration_sec' | 'watched_by_me'
> & {
  audio_versions: Pick<TutorialAudioVersion, 'language' | 'video_url'>[];
  chapters?: readonly LearningChapter[] | null;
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
