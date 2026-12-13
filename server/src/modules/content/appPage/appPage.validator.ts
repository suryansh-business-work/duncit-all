import { z } from 'zod';
import { arr, bool, filled, finite, gte, int, lte, maxItems, maxLen, num, obj, shape, str, trim } from '@utils/zod-fields';
import { TUTORIAL_LANGUAGES } from '@modules/support/tutorial/tutorial.model';
import { isHttpsUrl, optionalHttpsUrl, TUTORIAL_MAX_DURATION_SEC } from '@modules/support/tutorial/tutorial.validator';

/**
 * An app page as the Website portal saves it — the twin of `@duncit/forms/schemas`
 * makeAppPageSchema, mirrored here rather than imported. Every field is
 * optional: one left out keeps what is stored.
 */
export const APP_PAGE_LIMITS = { tagline: 120, about: 4000, highlights: 6, highlight: 120, screenshots: 8, url: 1000 } as const;

const link = (message: string) => str(z.string().check(maxLen(APP_PAGE_LIMITS.url)).refine(optionalHttpsUrl, message).optional(), { transforms: [trim] });

export const appPageInputSchema = obj(
  shape({
    tagline: str(z.string().check(maxLen(APP_PAGE_LIMITS.tagline)).optional(), { transforms: [trim] }),
    about: str(z.string().check(maxLen(APP_PAGE_LIMITS.about)).optional(), { transforms: [trim] }),
    highlights: arr(
      z
        .array(str(z.string().check(filled('Write the highlight or remove it'), maxLen(APP_PAGE_LIMITS.highlight)), { transforms: [trim] }))
        .check(maxItems(APP_PAGE_LIMITS.highlights, `At most ${APP_PAGE_LIMITS.highlights} highlights`))
        .optional()
    ),
    screenshots: arr(
      z
        .array(str(z.string().check(maxLen(APP_PAGE_LIMITS.url)).refine(isHttpsUrl, 'Each screenshot must be an https link'), { transforms: [trim] }))
        .check(maxItems(APP_PAGE_LIMITS.screenshots, `At most ${APP_PAGE_LIMITS.screenshots} screenshots`))
        .optional()
    ),
    promo_video_url: link('The promo video must be an https link'),
    promo_thumbnail_url: link('The promo thumbnail must be an https link'),
    promo_duration_sec: num(finite().check(int(), gte(0), lte(TUTORIAL_MAX_DURATION_SEC)).optional()),
    promo_language: str(z.enum(TUTORIAL_LANGUAGES).optional(), { oneOf: TUTORIAL_LANGUAGES }),
    is_published: bool(z.boolean().optional()),
  })
);

export type AppPageInput = z.infer<typeof appPageInputSchema>;
