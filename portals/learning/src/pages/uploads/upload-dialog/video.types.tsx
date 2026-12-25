import {
  LEARNING_PORTAL_KEYS,
  LEARNING_VIDEO_AUDIENCE,
  LEARNING_VIDEO_LIMITS,
  LEARNING_VIDEO_TOPIC,
  learningVideoMessages,
  makeLearningVideoSchema,
  type LearningVideoOutput,
} from '@duncit/forms/schemas';
import type { TutorialLanguageCode } from '@duncit/utils';
import { z } from 'zod';
import type { LearningVideoRow, LearningVideoStatus, UploadDefaults } from '../types';

/** The rules (limits, chapters in order, https links) are the server's and the MCP's: one schema in @duncit/forms. */
export { LEARNING_PORTAL_KEYS, LEARNING_VIDEO_LIMITS, learningVideoMessages };

/** The shared rules plus the one choice only this form has: the other-language recording to pair with. */
export const makeVideoFormSchema = (m: Parameters<typeof makeLearningVideoSchema>[0]) => makeLearningVideoSchema(m).safeExtend({ pair_with: z.string() });

/** What the form holds while it is open; `sort_order` is a number here and any text typed into the field. */
export interface VideoFormValues {
  title: string;
  description: string;
  portal: string;
  playlist: string;
  sort_order: number;
  language: TutorialLanguageCode;
  pair_key: string;
  status: LearningVideoStatus;
  video_url: string;
  thumbnail_url: string;
  duration_sec: number;
  size_bytes: number;
  chapters: { start_sec: number; title: string }[];
  /** The other-language recording's id; '' when none is picked. */
  pair_with: string;
}

export type VideoFormOutput = LearningVideoOutput & { pair_with: string };

/** A new video: nothing chosen yet, except the console and playlist of the page that opened the dialog. */
export const blankVideoValues = (defaults: UploadDefaults = {}): VideoFormValues => ({
  title: '',
  description: '',
  portal: defaults.portal ?? '',
  playlist: defaults.playlist ?? '',
  sort_order: 0,
  language: 'en',
  pair_key: '',
  status: 'DRAFT',
  video_url: '',
  thumbnail_url: '',
  duration_sec: 0,
  size_bytes: 0,
  chapters: [],
  pair_with: '',
});

/** An existing video as the form starts from it; nothing stored as null reaches a field. */
export const toVideoValues = (row: LearningVideoRow): VideoFormValues => ({
  title: row.title,
  description: row.description ?? '',
  portal: row.portal ?? '',
  playlist: row.playlist ?? '',
  sort_order: row.sort_order,
  language: row.language,
  pair_key: row.pair_key ?? '',
  status: row.status,
  video_url: row.video_url,
  thumbnail_url: row.thumbnail_url ?? '',
  duration_sec: row.duration_sec,
  size_bytes: row.size_bytes ?? 0,
  chapters: row.chapters.map(({ start_sec, title }) => ({ start_sec, title })),
  pair_with: '',
});

/** The `TutorialInput` the server takes: every video made here is staff training. */
export const toVideoInput = (values: VideoFormOutput) => ({
  title: values.title,
  description: values.description,
  topic: LEARNING_VIDEO_TOPIC,
  audience: LEARNING_VIDEO_AUDIENCE,
  language: values.language,
  status: values.status,
  video_url: values.video_url,
  thumbnail_url: values.thumbnail_url,
  duration_sec: values.duration_sec,
  size_bytes: values.size_bytes,
  sort_order: values.sort_order,
  portal: values.portal,
  playlist: values.playlist,
  pair_key: values.pair_key,
  chapters: values.chapters,
  ...(values.pair_with ? { pair_with: values.pair_with } : {}),
});
