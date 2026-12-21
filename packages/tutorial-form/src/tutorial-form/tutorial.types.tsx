import { z } from 'zod';
import { formatTutorialDuration, isSameRecordingLength, TUTORIAL_AUDIO_MAX_DRIFT_SEC } from '@duncit/utils';
import type { Tutorial, TutorialAudioVersion, TutorialInput, TutorialLanguage, TutorialSettings, TutorialStatus } from '@duncit/gql-types';

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

export const TUTORIAL_TITLE_MAX = 120;
export const TUTORIAL_DESCRIPTION_MAX = 1000;

const LANGUAGES = ['en', 'hi'] as const satisfies readonly TutorialLanguage[];
const STATUSES = ['DRAFT', 'PUBLISHED'] as const satisfies readonly TutorialStatus[];

/** Each language's name in the console's language — translation keys. */
export const TUTORIAL_LANGUAGE_NAMES: Readonly<Record<TutorialLanguage, string>> = {
  en: 'support.tutorials.languageEnglish',
  hi: 'support.tutorials.languageHindi',
};

/** A Learning is recorded in one of two languages; its second recording is in the other. */
export const otherLanguage = (language: TutorialLanguage): TutorialLanguage => (language === 'en' ? 'hi' : 'en');

/** The field shows the other language only, so a version left in the main one is neither checked nor sent. */
const inOtherLanguages = <V extends { language: TutorialLanguage }>({ language, audio_versions }: { language: TutorialLanguage; audio_versions: V[] }) =>
  audio_versions.filter((version) => version.language !== language);

/** The length limits, for a video whose length the browser could read. */
function lengthProblem(seconds: number, settings: TutorialSettings, t: Translate): string | null {
  if (seconds <= 0) return null;
  if (seconds < settings.min_duration_sec) {
    return t('support.tutorials.errTooShort', { vars: { min: formatTutorialDuration(settings.min_duration_sec) } });
  }
  if (seconds > settings.max_duration_sec) {
    return t('support.tutorials.errTooLong', { vars: { max: formatTutorialDuration(settings.max_duration_sec) } });
  }
  return null;
}

/**
 * Built per render so every message follows the console's language. With
 * `settings`, Learnings › Settings applies too — the same limits the server
 * refuses on; `savedVideoUrl` is a video already accepted, never re-judged.
 * The duncit.com/apps tags are checked against the known ids by the server.
 */
export const tutorialSchema = (t: Translate, settings: TutorialSettings | null = null, savedVideoUrl = '') =>
  z
    .object({
      title: z
        .string()
        .trim()
        .min(1, t('support.tutorials.errTitle'))
        .max(TUTORIAL_TITLE_MAX, t('support.tutorials.errTitleMax', { vars: { max: TUTORIAL_TITLE_MAX } })),
      description: z
        .string()
        .trim()
        .max(TUTORIAL_DESCRIPTION_MAX, t('support.tutorials.errDescriptionMax', { vars: { max: TUTORIAL_DESCRIPTION_MAX } })),
      topic: z.string().trim().min(1, t('support.tutorials.errTopic')),
      language: z.enum(LANGUAGES),
      status: z.enum(STATUSES),
      video_url: z.string().trim().min(1, t('support.tutorials.errVideo')),
      audio_versions: z.array(z.object({ language: z.enum(LANGUAGES), video_url: z.string().trim().min(1), duration_sec: z.number().int().min(0) })),
      thumbnail_url: z.string().trim(),
      duration_sec: z.number().int().min(0),
      sort_order: z.coerce
        .number({ error: t('support.tutorials.errOrder') })
        .int(t('support.tutorials.errOrder'))
        .min(0, t('support.tutorials.errOrder'))
        .max(9999, t('support.tutorials.errOrder')),
      apps: z.array(z.string()).transform((ids) => [...new Set(ids)]),
    })
    .superRefine((values, ctx) => {
      const refuse = (field: string, message: string) => ctx.addIssue({ code: 'custom', path: [field], message });
      const uneven = inOtherLanguages(values).find((version) => !isSameRecordingLength(values.duration_sec, version.duration_sec));
      if (uneven) {
        refuse('audio_versions', t('support.tutorials.errAudioLength', { vars: { language: t(TUTORIAL_LANGUAGE_NAMES[uneven.language]), max: TUTORIAL_AUDIO_MAX_DRIFT_SEC } }));
      }
      if (!settings) return;
      if (settings.require_thumbnail && !values.thumbnail_url) refuse('thumbnail_url', t('support.tutorials.errThumbnail'));
      if (settings.require_description && !values.description) refuse('description', t('support.tutorials.errDescription'));
      if (values.video_url === savedVideoUrl) return;
      const length = lengthProblem(values.duration_sec, settings, t);
      if (length) refuse('video_url', length);
    })
    .transform((values) => ({ ...values, audio_versions: inOtherLanguages(values) }));

export type TutorialFormValues = z.input<ReturnType<typeof tutorialSchema>>;
export type TutorialFormOutput = z.output<ReturnType<typeof tutorialSchema>>;
export type TutorialAudioVersionValue = TutorialFormValues['audio_versions'][number];

export interface TutorialOption {
  value: string;
  label: string;
}

/** What the editor reads off a saved Learning. */
export type TutorialFormSource = Pick<
  Tutorial,
  'title' | 'description' | 'topic' | 'language' | 'status' | 'video_url' | 'thumbnail_url' | 'duration_sec' | 'sort_order' | 'apps'
> & { audio_versions: Pick<TutorialAudioVersion, 'language' | 'video_url' | 'duration_sec'>[] };

/** A new Learning: the first topic, and the apps it starts listed under (the Website console's current app). */
export const blankTutorialValues = (topic = '', apps: string[] = []): TutorialFormValues => ({
  title: '',
  description: '',
  topic,
  language: 'en',
  status: 'DRAFT',
  video_url: '',
  audio_versions: [],
  thumbnail_url: '',
  duration_sec: 0,
  sort_order: 0,
  apps,
});

export const toTutorialFormValues = (row: TutorialFormSource): TutorialFormValues => ({
  title: row.title,
  description: row.description,
  topic: row.topic,
  language: row.language,
  status: row.status,
  video_url: row.video_url,
  // Field by field: the server's __typename must not go back in the input.
  audio_versions: row.audio_versions.map(({ language, video_url, duration_sec }) => ({ language, video_url, duration_sec })),
  thumbnail_url: row.thumbnail_url,
  duration_sec: row.duration_sec,
  sort_order: row.sort_order,
  apps: row.apps,
});

export const toTutorialInput = (values: TutorialFormOutput): TutorialInput => ({
  title: values.title,
  description: values.description,
  topic: values.topic,
  language: values.language,
  status: values.status,
  video_url: values.video_url,
  audio_versions: values.audio_versions,
  thumbnail_url: values.thumbnail_url,
  duration_sec: values.duration_sec,
  sort_order: values.sort_order,
  apps: values.apps,
});
