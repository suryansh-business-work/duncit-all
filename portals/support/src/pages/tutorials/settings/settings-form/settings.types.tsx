import { z } from 'zod';
import type { TutorialSettings, TutorialSettingsInput, UploadStorage } from '@duncit/gql-types';

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** The server's own bounds (tutorialSettings.validator). */
export const MAX_VIDEO_MB = 300;
export const MAX_LENGTH_SEC = 900;
export const VIDEO_FORMATS = ['mp4', 'mov', 'webm', 'm4v'] as const;
/** ImageKit's ceiling on one file; a larger one is refused there. */
export const IMAGEKIT_MAX_MB = 20;

const STORAGES = ['AUTO', 'VPS', 'IMAGEKIT'] as const satisfies readonly UploadStorage[];

const wholeNumber = (min: number, max: number, message: string) =>
  z.coerce.number({ error: message }).int(message).min(min, message).max(max, message);

export const tutorialSettingsSchema = (t: Translate) => {
  const length = (min: number) =>
    wholeNumber(min, MAX_LENGTH_SEC, t('support.tutorialSettings.errLength', { vars: { min, max: MAX_LENGTH_SEC } }));
  return z
    .object({
      video_storage: z.enum(STORAGES),
      max_video_mb: wholeNumber(1, MAX_VIDEO_MB, t('support.tutorialSettings.errMaxMb', { vars: { max: MAX_VIDEO_MB } })),
      allowed_video_formats: z.array(z.enum(VIDEO_FORMATS)).min(1, t('support.tutorialSettings.errFormats')),
      min_duration_sec: length(0),
      max_duration_sec: length(1),
      require_vertical: z.boolean(),
      require_thumbnail: z.boolean(),
      require_description: z.boolean(),
      allow_share: z.boolean(),
      allow_download: z.boolean(),
      allow_save: z.boolean(),
      allow_rating: z.boolean(),
      allow_comments: z.boolean(),
      allow_report: z.boolean(),
      show_insights: z.boolean(),
    })
    .refine((values) => values.min_duration_sec <= values.max_duration_sec, {
      path: ['min_duration_sec'],
      message: t('support.tutorialSettings.errLengthOrder'),
    });
};

export type TutorialSettingsValues = z.input<ReturnType<typeof tutorialSettingsSchema>>;
export type TutorialSettingsOutput = z.output<ReturnType<typeof tutorialSettingsSchema>>;

const isFormat = (value: string): value is (typeof VIDEO_FORMATS)[number] =>
  (VIDEO_FORMATS as readonly string[]).includes(value);

export const toSettingsValues = (settings: TutorialSettings): TutorialSettingsValues => ({
  video_storage: settings.video_storage,
  max_video_mb: settings.max_video_mb,
  allowed_video_formats: settings.allowed_video_formats.filter(isFormat),
  min_duration_sec: settings.min_duration_sec,
  max_duration_sec: settings.max_duration_sec,
  require_vertical: settings.require_vertical,
  require_thumbnail: settings.require_thumbnail,
  require_description: settings.require_description,
  allow_share: settings.allow_share,
  allow_download: settings.allow_download,
  allow_save: settings.allow_save,
  allow_rating: settings.allow_rating,
  allow_comments: settings.allow_comments,
  allow_report: settings.allow_report,
  show_insights: settings.show_insights,
});

export const toSettingsInput = (values: TutorialSettingsOutput): TutorialSettingsInput => ({ ...values });
