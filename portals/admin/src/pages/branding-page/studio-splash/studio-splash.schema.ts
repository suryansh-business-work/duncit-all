import { z } from 'zod';
import { HTTPS_URL } from '@duncit/regex';
import type { StudioSplashValues } from './studio-splash.types';

/**
 * A studio app's boot splash. The server twin is
 * `server/src/modules/platform/settings/studioSplash.ts`: change both together.
 * Blank is allowed, and means the app shows its own mark.
 */
export function makeStudioSplashSchema(t: (key: string) => string) {
  const asset = z
    .string()
    .trim()
    .refine((url) => url === '' || HTTPS_URL.test(url), t('admin.branding.studioSplashHttps'));
  const type = z.enum(['IMAGE', 'VIDEO']);
  return z.object({ splash_url: asset, splash_type: type, splash_fold_url: asset, splash_fold_type: type });
}

/** The server's answer as form values, without its `app` (the input has no such field). */
export const toStudioSplashValues = (splash: StudioSplashValues): StudioSplashValues => ({
  splash_url: splash.splash_url,
  splash_type: splash.splash_type,
  splash_fold_url: splash.splash_fold_url,
  splash_fold_type: splash.splash_fold_type,
});
