import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import { isInstagramHandle } from '@duncit/regex';

/** The lookup: whose profile, and the place its captions and hashtags are compared with. */
export interface SocialIntelLookupValues {
  username: string;
  city: string;
  area: string;
  refresh: boolean;
}

export const LOOKUP_LIMITS = { username: 200, place: 80 } as const;

export const lookupDefaults: SocialIntelLookupValues = { username: '', city: '', area: '', refresh: false };

/** "https://www.instagram.com/lucknowtheatre/" or "@lucknowtheatre" → "lucknowtheatre"; the server reads the same forms. */
export function handleOf(raw: string): string {
  const text = raw.trim();
  if (text.toLowerCase().includes('instagram.com')) {
    try {
      const url = new URL(text.startsWith('http') ? text : `https://${text}`);
      return (url.pathname.split('/').find(Boolean) ?? '').toLowerCase();
    } catch {
      return '';
    }
  }
  return (text.startsWith('@') ? text.slice(1) : text).toLowerCase();
}

export const lookupSchema = (t: Translate) =>
  z.object({
    username: z
      .string()
      .trim()
      .min(1, t('marketing.socialIntel.usernameRequired'))
      .max(LOOKUP_LIMITS.username, t('marketing.socialIntel.usernameInvalid'))
      // An empty value is the `min` message's to report, not this one's.
      .refine((value) => value === '' || isInstagramHandle(handleOf(value)), t('marketing.socialIntel.usernameInvalid')),
    city: z.string().trim().max(LOOKUP_LIMITS.place, t('marketing.socialIntel.placeTooLong', { vars: { max: LOOKUP_LIMITS.place } })),
    area: z.string().trim().max(LOOKUP_LIMITS.place, t('marketing.socialIntel.placeTooLong', { vars: { max: LOOKUP_LIMITS.place } })),
    refresh: z.boolean(),
  });

export interface SocialIntelLookupFormProps {
  busy: boolean;
  onSubmit: (values: SocialIntelLookupValues) => void;
}
