/**
 * What the video management screen reads and sends. Typed here, exactly as the
 * server's SDL (Learning contract section 4), until @duncit/gql-types is
 * regenerated from the server that adds `learningVideosTable`.
 */
import type { TutorialLanguageCode } from '@duncit/utils';

export type LearningVideoStatus = 'DRAFT' | 'PUBLISHED';

export interface LearningVideoChapter {
  start_sec: number;
  title: string;
}

/** One recording of a training video, as the management table lists it (and as the edit form starts from). */
export interface LearningVideoRow {
  id: string;
  title: string;
  description: string | null;
  portal: string | null;
  playlist: string | null;
  language: TutorialLanguageCode;
  pair_key: string | null;
  status: LearningVideoStatus;
  audience: string;
  duration_sec: number;
  size_bytes: number | null;
  video_url: string;
  thumbnail_url: string | null;
  sort_order: number;
  chapters: LearningVideoChapter[];
  /** Times it was watched to the end. */
  completions: number;
  view_count: number;
  like_count: number;
  comment_count: number;
  created_at: string;
  updated_at: string;
}

export interface LearningVideosData {
  learningVideosTable: { total: number; rows: LearningVideoRow[] };
}

/** What the "Add upload" button of a page fills in beforehand. */
export interface UploadDefaults {
  portal?: string;
  playlist?: string;
}

export interface VideoUploadDialogProps {
  open: boolean;
  onClose: () => void;
  /** Pre-fills a new video's console and playlist (ignored when `video` is given). */
  defaults?: UploadDefaults;
  /** An existing video to edit; left out, the dialog adds one. */
  video?: LearningVideoRow;
  /** Called once the video is saved (and its captions, when there were some), before the dialog closes. */
  onSaved?: () => void;
}
