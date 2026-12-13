import { z } from 'zod';
import { HTTPS_URL } from '@duncit/regex';
import { TUTORIAL_LANGUAGES } from '@duncit/utils';
import type { Translate } from './translate';

/** The limits of an app's page on duncit.com/apps/<id> — the server's `saveAppPage` checks the same numbers. */
export const APP_PAGE_TAGLINE_MAX = 120;
export const APP_PAGE_ABOUT_MAX = 4000;
export const APP_PAGE_HIGHLIGHTS_MAX = 6;
export const APP_PAGE_HIGHLIGHT_MAX = 120;
export const APP_PAGE_SCREENSHOTS_MAX = 8;
/** Longest promo video, in seconds (15 minutes). */
export const APP_PAGE_PROMO_MAX_SEC = 900;

export interface AppPageMessages {
  taglineTooLong: string;
  aboutTooLong: string;
  highlightRequired: string;
  highlightTooLong: string;
  highlightsTooMany: string;
  screenshotHttps: string;
  screenshotsTooMany: string;
  promoVideoHttps: string;
  promoThumbnailHttps: string;
  promoDuration: string;
  promoLanguage: string;
}

/** The Details form's sentences, from `websiteApp.apps.page.*`. */
export const appPageMessages = (t: Translate): AppPageMessages => ({
  taglineTooLong: t('websiteApp.apps.page.taglineTooLong', { vars: { max: APP_PAGE_TAGLINE_MAX } }),
  aboutTooLong: t('websiteApp.apps.page.aboutTooLong', { vars: { max: APP_PAGE_ABOUT_MAX } }),
  highlightRequired: t('websiteApp.apps.page.highlightRequired'),
  highlightTooLong: t('websiteApp.apps.page.highlightTooLong', { vars: { max: APP_PAGE_HIGHLIGHT_MAX } }),
  highlightsTooMany: t('websiteApp.apps.page.highlightsTooMany', { vars: { max: APP_PAGE_HIGHLIGHTS_MAX } }),
  screenshotHttps: t('websiteApp.apps.page.screenshotHttps'),
  screenshotsTooMany: t('websiteApp.apps.page.screenshotsTooMany', { vars: { max: APP_PAGE_SCREENSHOTS_MAX } }),
  promoVideoHttps: t('websiteApp.apps.page.promoVideoHttps'),
  promoThumbnailHttps: t('websiteApp.apps.page.promoThumbnailHttps'),
  promoDuration: t('websiteApp.apps.page.promoDuration', { vars: { max: APP_PAGE_PROMO_MAX_SEC } }),
  promoLanguage: t('websiteApp.apps.page.promoLanguage'),
});

/** Empty, or a secure absolute link. */
const optionalHttps = (message: string) =>
  z
    .string(message)
    .trim()
    .refine((value) => value === '' || HTTPS_URL.test(value), message);

/** The Details tab of an app in the Website portal, and `AppPageInput` on the server. */
export const makeAppPageSchema = (m: AppPageMessages) =>
  z.object({
    tagline: z.string(m.taglineTooLong).trim().max(APP_PAGE_TAGLINE_MAX, m.taglineTooLong),
    about: z.string(m.aboutTooLong).trim().max(APP_PAGE_ABOUT_MAX, m.aboutTooLong),
    highlights: z
      .array(z.string(m.highlightRequired).trim().min(1, m.highlightRequired).max(APP_PAGE_HIGHLIGHT_MAX, m.highlightTooLong))
      .max(APP_PAGE_HIGHLIGHTS_MAX, m.highlightsTooMany),
    screenshots: z
      .array(z.string(m.screenshotHttps).trim().regex(HTTPS_URL, m.screenshotHttps))
      .max(APP_PAGE_SCREENSHOTS_MAX, m.screenshotsTooMany),
    promo_video_url: optionalHttps(m.promoVideoHttps),
    promo_thumbnail_url: optionalHttps(m.promoThumbnailHttps),
    promo_duration_sec: z.number(m.promoDuration).int(m.promoDuration).min(0, m.promoDuration).max(APP_PAGE_PROMO_MAX_SEC, m.promoDuration),
    promo_language: z.enum(TUTORIAL_LANGUAGES, m.promoLanguage),
    is_published: z.boolean(),
  });

export type AppPageValues = z.infer<ReturnType<typeof makeAppPageSchema>>;

/** A page nobody has written yet — what the server returns for an app with no record. */
export const appPageDefaults: AppPageValues = {
  tagline: '',
  about: '',
  highlights: [],
  screenshots: [],
  promo_video_url: '',
  promo_thumbnail_url: '',
  promo_duration_sec: 0,
  promo_language: 'en',
  is_published: false,
};
