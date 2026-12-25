import { isObjectIdOrHexString } from 'mongoose';
import { z } from 'zod';
import { arr, bool, filled, finite, gte, int, lte, matches, maxItems, maxLen, num, obj, shape, str, trim, lowercase } from '@utils/zod-fields';
// The server mirrors @duncit/regex URL_SLUG rather than importing it (see username.ts).
import { CMS_SLUG_PATTERN as URL_SLUG } from '@modules/content/cms/cms.constants';
import { isAppPageAppId } from '@modules/content/appPage/appPage.apps';
import { TUTORIAL_AUDIENCES, TUTORIAL_LANGUAGES, TUTORIAL_STATUSES } from './tutorial.model';
import { isStaffLearningPortal } from './tutorial.audience';
import { pairKey, renditions, videoBytes } from './learningVideo.validator';

export const isHttpsUrl = (value: string) => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

export const optionalHttpsUrl = (value: string) => value === '' || isHttpsUrl(value);

/**
 * The duncit.com/apps ids a learning is listed under, each named once. Left out,
 * an edit keeps what is stored: Support portal builds from before the field send none.
 */
const appIds = arr(
  z
    .array(str(z.string().refine(isAppPageAppId, 'Pick the apps from the list'), { transforms: [trim, lowercase] }))
    .transform((ids) => [...new Set(ids)])
    .optional()
);

const videoUrl = str(
  z
    .string()
    .check(filled('Upload the video first'), maxLen(1000))
    .refine(isHttpsUrl, 'The video must be an https link'),
  { required: 'Upload the video first', transforms: [trim] }
);

const durationSec = () => num(finite().check(int(), gte(0), lte(TUTORIAL_MAX_DURATION_SEC)), { default: 0 });

/** Longest tutorial the feed accepts — the format is "2–3 minutes", with room. */
export const TUTORIAL_MAX_DURATION_SEC = 15 * 60;
/** Longest comment or reply; mirrors `TUTORIAL_COMMENT_MAX` in @duncit/utils (server/src imports no `@duncit/*`). */
export const TUTORIAL_COMMENT_MAX = 1000;
/** Longest reason a moderator gives when removing a comment. */
export const TUTORIAL_COMMENT_REASON_MAX = 300;

/** The same video in other languages, each named once. Left out, an edit keeps what is stored. */
const audioVersions = arr(
  z
    .array(
      obj(
        shape({
          language: str(z.enum(TUTORIAL_LANGUAGES), { oneOf: TUTORIAL_LANGUAGES, required: true }),
          video_url: videoUrl,
          duration_sec: durationSec(),
        })
      )
    )
    .refine((versions) => new Set(versions.map((version) => version.language)).size === versions.length, 'Add each language once')
    .optional()
);

/** Most chapters one video lists. */
export const TUTORIAL_MAX_CHAPTERS = 30;
export const TUTORIAL_PLAYLIST_MAX = 120;

/** Each chapter starts after the one before it. */
const ascending = (chapters: readonly { start_sec: number }[]) =>
  chapters.every((chapter, index) => index === 0 || chapter.start_sec > chapters[index - 1].start_sec);

/** Jump points inside the video, in order. Left out, an edit keeps what is stored; [] removes them. */
const chapters = arr(
  z
    .array(
      obj(
        shape({
          start_sec: num(finite().check(int(), gte(0), lte(TUTORIAL_MAX_DURATION_SEC)), { required: 'Say where the chapter starts' }),
          title: str(z.string().check(filled('Give the chapter a title'), maxLen(120)), {
            required: 'Give the chapter a title',
            transforms: [trim],
          }),
        })
      )
    )
    .check(maxItems(TUTORIAL_MAX_CHAPTERS, `Add at most ${TUTORIAL_MAX_CHAPTERS} chapters`))
    .refine(ascending, 'Put the chapters in order, each starting after the one before')
    .optional()
);

/** Every chapter starts before the video ends; a length of 0 is "not read", so nothing to check. */
const withinDuration = (list: unknown, duration: unknown) =>
  typeof duration !== 'number' ||
  duration <= 0 ||
  !Array.isArray(list) ||
  (list as { start_sec?: unknown }[]).every((chapter) => typeof chapter.start_sec !== 'number' || chapter.start_sec < duration);

/** Who may watch it, and the chapters against the video's length. */
const TUTORIAL_INPUT_TESTS = [
  { message: 'Pick the portal this staff video is for', test: (v: Record<string, unknown>) => v.audience !== 'STAFF' || !!v.portal },
  { message: 'Each chapter must start before the video ends', test: (v: Record<string, unknown>) => withinDuration(v.chapters, v.duration_sec) },
];

export const tutorialInputSchema = obj(
  shape({
    title: str(z.string().check(filled('Give the tutorial a title'), maxLen(120)), {
      required: 'Give the tutorial a title',
      transforms: [trim],
    }),
    description: str(z.string().check(maxLen(1000)), { transforms: [trim], default: '' }),
    topic: str(z.string().check(filled('Pick a topic'), maxLen(60)), { required: 'Pick a topic', transforms: [trim] }),
    language: str(z.enum(TUTORIAL_LANGUAGES), { oneOf: TUTORIAL_LANGUAGES, required: true }),
    video_url: videoUrl,
    thumbnail_url: str(
      z.string().check(maxLen(1000)).refine(optionalHttpsUrl, 'The thumbnail must be an https link'),
      { transforms: [trim], default: '' }
    ),
    duration_sec: durationSec(),
    status: str(z.enum(TUTORIAL_STATUSES), { oneOf: TUTORIAL_STATUSES, default: 'DRAFT' }),
    sort_order: num(finite().check(int(), gte(0), lte(9999)), { default: 0 }),
    apps: appIds,
    audio_versions: audioVersions,
    // Left out, an edit keeps who may watch it: Support portal builds from before the field send none.
    audience: str(z.enum(TUTORIAL_AUDIENCES).optional(), { oneOf: TUTORIAL_AUDIENCES }),
    portal: str(
      z
        .string()
        .refine((key) => key === '' || isStaffLearningPortal(key), 'Pick the portal from the list')
        .nullable()
        .optional(),
      { transforms: [trim, lowercase] }
    ),
    playlist: str(z.string().check(maxLen(TUTORIAL_PLAYLIST_MAX)).optional(), { transforms: [trim] }),
    chapters,
    pair_key: pairKey,
    renditions,
    size_bytes: videoBytes,
    pair_with: str(
      z
        .string()
        .refine((id) => id === '' || isObjectIdOrHexString(id), 'Pick the other language video from the list')
        .optional(),
      { transforms: [trim] }
    ),
  }, { tests: TUTORIAL_INPUT_TESTS })
);

export type TutorialInput = z.infer<typeof tutorialInputSchema>;

export const tutorialTopicInputSchema = obj(
  shape({
    key: str(
      z
        .string()
        .check(filled('Give the topic a key'), maxLen(60), matches(URL_SLUG, 'Use lowercase letters, numbers and hyphens')),
      { required: 'Give the topic a key', transforms: [trim, lowercase] }
    ),
    label: str(z.string().check(filled('Give the topic a name'), maxLen(60)), {
      required: 'Give the topic a name',
      transforms: [trim],
    }),
    sort_order: num(finite().check(int(), gte(0), lte(9999)), { default: 0 }),
    is_active: bool(z.boolean(), { default: true }),
  })
);

export type TutorialTopicInput = z.infer<typeof tutorialTopicInputSchema>;
