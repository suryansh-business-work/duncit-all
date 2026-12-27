import { z } from 'zod';
import { makeRules } from '../../../lib/rules';
import type { Translate } from '../../../lib/translate';
import type { StoreOccasion } from '../../../queries/occasions';
import { STORE_THEME_KEYS } from '../occasion-themes';

type Theme = StoreOccasion['theme'];
const THEMES = Object.keys(STORE_THEME_KEYS) as [Theme, ...Theme[]];

/** Mirrors the server's `StoreOccasionInput`. */
export const makeOccasionSchema = (t: Translate) => {
  const r = makeRules(t);
  return z
    .object({
      label: r.requiredText(60),
      theme: z.enum(THEMES),
      effects_enabled: z.boolean(),
      greeting: r.optionalText(80),
      starts_at: r.requiredText(40),
      ends_at: r.requiredText(40),
      logo_url: r.optionalHttpsUrl(),
      favicon_url: r.optionalHttpsUrl(),
      background_url: r.optionalHttpsUrl(),
      background_color: r.color(),
      announcement_text: r.optionalText(160),
      is_active: z.boolean(),
    })
    .refine((occasion) => !occasion.starts_at || !occasion.ends_at || occasion.ends_at > occasion.starts_at, { path: ['ends_at'], message: t('ecommPortal.homePage.endsAfterStart') });
};

export type OccasionValues = z.infer<ReturnType<typeof makeOccasionSchema>>;

export const toOccasionValues = (occasion: StoreOccasion | null): OccasionValues => ({
  label: occasion?.label ?? '',
  theme: occasion?.theme ?? 'DIWALI',
  effects_enabled: occasion?.effects_enabled ?? true,
  greeting: occasion?.greeting ?? '',
  starts_at: occasion?.starts_at ?? '',
  ends_at: occasion?.ends_at ?? '',
  logo_url: occasion?.logo_url ?? '',
  favicon_url: occasion?.favicon_url ?? '',
  background_url: occasion?.background_url ?? '',
  background_color: occasion?.background_color ?? '',
  announcement_text: occasion?.announcement_text ?? '',
  is_active: occasion?.is_active ?? true,
});
