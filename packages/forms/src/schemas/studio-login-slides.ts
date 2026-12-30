import { z } from 'zod';
import { HTTPS_URL } from '@duncit/regex';

import type { Translate } from './translate';

/**
 * A studio app's login slider (Admin > Login Pages): the pictures across the
 * top of its login screen, in order. The server twin is
 * `server/src/modules/platform/settings/studioLoginSlides.ts` — change both
 * together. No pictures is allowed: the app then shows the ones it ships with.
 */
export const STUDIO_LOGIN_SLIDES_MAX = 8;

/** The member app's first-visit intro has three slides, so three pictures. */
export const MEMBER_INTRO_SLIDES_MAX = 3;

export function makeStudioLoginSlidesSchema(t: Translate, max: number = STUDIO_LOGIN_SLIDES_MAX) {
  return z.object({
    slides: z
      .array(
        z.object({
          url: z.string().trim().min(1, t('admin.loginPages.slideRequired')).regex(HTTPS_URL, t('admin.loginPages.slideHttps')),
        }),
      )
      .max(max, t('admin.loginPages.slidesMax', { vars: { max } })),
  });
}

export type StudioLoginSlidesValues = z.infer<ReturnType<typeof makeStudioLoginSlidesSchema>>;

export const studioLoginSlidesDefaults: StudioLoginSlidesValues = { slides: [] };

/** The form's rows as the mutation takes them: the addresses, in order. */
export const toStudioLoginSlideUrls = (values: StudioLoginSlidesValues): string[] => values.slides.map((slide) => slide.url.trim());

/** The server's list as form rows. */
export const fromStudioLoginSlideUrls = (urls: readonly string[]): StudioLoginSlidesValues => ({ slides: urls.map((url) => ({ url })) });
