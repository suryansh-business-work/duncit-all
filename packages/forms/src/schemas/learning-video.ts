import { z } from 'zod';
import { HTTPS_URL } from '@duncit/regex';
import { TUTORIAL_LANGUAGES } from '@duncit/utils';
import type { Translate } from './translate';

/**
 * Learning console › Video uploads: one staff training video, and the comments
 * under it. The MCP `learning` connector and the server validators apply the
 * same numbers, so a limit lives here once.
 */

/** The consoles a staff Learning can be filed under. */
export const LEARNING_PORTAL_KEYS = ['crm', 'finance', 'support', 'marketing', 'onboarding', 'admin', 'partners'] as const;
export type LearningPortalKey = (typeof LEARNING_PORTAL_KEYS)[number];

export const LEARNING_VIDEO_STATUSES = ['DRAFT', 'PUBLISHED'] as const;

/** The audience and topic every video made in the Learning console carries. */
export const LEARNING_VIDEO_AUDIENCE = 'STAFF' as const;
export const LEARNING_VIDEO_TOPIC = 'staff-training';

export const LEARNING_VIDEO_LIMITS = {
  titleMax: 120,
  descriptionMax: 1000,
  playlistMax: 120,
  pairKeyMax: 60,
  chaptersMax: 30,
  chapterTitleMax: 120,
  sortOrderMax: 9999,
} as const;

/** A comment's text: 1 to this many characters, plain text. */
export const LEARNING_COMMENT_MAX = 1000;
/** A moderator's reason for removing a comment. */
export const LEARNING_COMMENT_REASON_MAX = 300;

export interface LearningVideoMessages {
  titleRequired: string;
  titleTooLong: string;
  descriptionTooLong: string;
  portalRequired: string;
  playlistTooLong: string;
  orderInvalid: string;
  pairKeyTooLong: string;
  pairKeyBlank: string;
  videoRequired: string;
  videoHttps: string;
  thumbnailHttps: string;
  chaptersTooMany: string;
  chapterStartInvalid: string;
  chapterTitleRequired: string;
  chapterTitleTooLong: string;
  chapterOutOfOrder: string;
  chapterAfterEnd: string;
}

/** The sentences, from `learning.uploads.*`. */
export const learningVideoMessages = (t: Translate): LearningVideoMessages => ({
  titleRequired: t('learning.uploads.errTitle'),
  titleTooLong: t('learning.uploads.errTitleMax', { vars: { max: LEARNING_VIDEO_LIMITS.titleMax } }),
  descriptionTooLong: t('learning.uploads.errDescriptionMax', { vars: { max: LEARNING_VIDEO_LIMITS.descriptionMax } }),
  portalRequired: t('learning.uploads.errPortal'),
  playlistTooLong: t('learning.uploads.errPlaylistMax', { vars: { max: LEARNING_VIDEO_LIMITS.playlistMax } }),
  orderInvalid: t('learning.uploads.errOrder', { vars: { max: LEARNING_VIDEO_LIMITS.sortOrderMax } }),
  pairKeyTooLong: t('learning.uploads.errPairKeyMax', { vars: { max: LEARNING_VIDEO_LIMITS.pairKeyMax } }),
  pairKeyBlank: t('learning.uploads.errPairKeySpace'),
  videoRequired: t('learning.uploads.errVideo'),
  videoHttps: t('learning.uploads.errVideoLink'),
  thumbnailHttps: t('learning.uploads.errThumbnailLink'),
  chaptersTooMany: t('learning.uploads.errChaptersMax', { vars: { max: LEARNING_VIDEO_LIMITS.chaptersMax } }),
  chapterStartInvalid: t('learning.uploads.errChapterStart'),
  chapterTitleRequired: t('learning.uploads.errChapterTitle'),
  chapterTitleTooLong: t('learning.uploads.errChapterTitleMax', { vars: { max: LEARNING_VIDEO_LIMITS.chapterTitleMax } }),
  chapterOutOfOrder: t('learning.uploads.errChapterOrder'),
  chapterAfterEnd: t('learning.uploads.errChapterEnd'),
});

const noWhitespace = (value: string) => [...value].every((char) => char.trim() !== '');

/** An empty value passes: the field's own `min(1)` says it is required, so one problem gives one message. */
const isEmptyOrHttps = (value: string) => value === '' || HTTPS_URL.test(value);

/**
 * One Learning as the upload dialog saves it (the server's `createTutorial` /
 * `updateTutorial` take the rest: audience STAFF and topic `staff-training`).
 * Chapters run in order, each starting before the video ends.
 */
export const makeLearningVideoSchema = (m: LearningVideoMessages) =>
  z
    .object({
      title: z.string().trim().min(1, m.titleRequired).max(LEARNING_VIDEO_LIMITS.titleMax, m.titleTooLong),
      description: z.string().trim().max(LEARNING_VIDEO_LIMITS.descriptionMax, m.descriptionTooLong),
      portal: z.enum(LEARNING_PORTAL_KEYS, m.portalRequired),
      playlist: z.string().trim().max(LEARNING_VIDEO_LIMITS.playlistMax, m.playlistTooLong),
      sort_order: z.coerce
        .number({ error: m.orderInvalid })
        .int(m.orderInvalid)
        .min(0, m.orderInvalid)
        .max(LEARNING_VIDEO_LIMITS.sortOrderMax, m.orderInvalid),
      language: z.enum(TUTORIAL_LANGUAGES),
      pair_key: z
        .string()
        .trim()
        .max(LEARNING_VIDEO_LIMITS.pairKeyMax, m.pairKeyTooLong)
        .refine(noWhitespace, m.pairKeyBlank),
      status: z.enum(LEARNING_VIDEO_STATUSES),
      video_url: z.string().trim().min(1, m.videoRequired).refine(isEmptyOrHttps, m.videoHttps),
      thumbnail_url: z.string().trim().refine(isEmptyOrHttps, m.thumbnailHttps),
      duration_sec: z.number().int().min(0),
      size_bytes: z.number().min(0),
      chapters: z
        .array(
          z.object({
            start_sec: z.number(m.chapterStartInvalid).int(m.chapterStartInvalid).min(0, m.chapterStartInvalid),
            title: z.string().trim().min(1, m.chapterTitleRequired).max(LEARNING_VIDEO_LIMITS.chapterTitleMax, m.chapterTitleTooLong),
          }),
        )
        .max(LEARNING_VIDEO_LIMITS.chaptersMax, m.chaptersTooMany),
    })
    .superRefine((values, ctx) => {
      values.chapters.forEach((chapter, index) => {
        const previous = values.chapters[index - 1];
        if (previous && chapter.start_sec <= previous.start_sec) {
          ctx.addIssue({ code: 'custom', path: ['chapters', index, 'start_sec'], message: m.chapterOutOfOrder });
        } else if (values.duration_sec > 0 && chapter.start_sec >= values.duration_sec) {
          ctx.addIssue({ code: 'custom', path: ['chapters', index, 'start_sec'], message: m.chapterAfterEnd });
        }
      });
    });

export type LearningVideoValues = z.input<ReturnType<typeof makeLearningVideoSchema>>;
export type LearningVideoOutput = z.output<ReturnType<typeof makeLearningVideoSchema>>;

/** A comment under a Learning, or the reply to one: 1..1000 characters of plain text. */
export const makeLearningCommentSchema = (t: Translate) =>
  z.object({
    text: z
      .string()
      .trim()
      .min(1, t('learning.comments.errRequired'))
      .max(LEARNING_COMMENT_MAX, t('learning.comments.errTooLong', { vars: { max: LEARNING_COMMENT_MAX } })),
  });

export type LearningCommentValues = z.input<ReturnType<typeof makeLearningCommentSchema>>;

/** A moderator's reason for removing a comment: optional, and short. */
export const makeLearningCommentRemovalSchema = (t: Translate) =>
  z.object({
    reason: z
      .string()
      .trim()
      .max(LEARNING_COMMENT_REASON_MAX, t('learning.comments.errReasonTooLong', { vars: { max: LEARNING_COMMENT_REASON_MAX } })),
  });

export type LearningCommentRemovalValues = z.input<ReturnType<typeof makeLearningCommentRemovalSchema>>;
