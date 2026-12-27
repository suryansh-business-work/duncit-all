import { createHash } from 'node:crypto';
import { logs } from '@observability/log';
import { TranslationModel } from '@modules/platform/localization/localization.model';
import { localizationService } from '@modules/platform/localization/localization.service';
import { SHIPPED_CLIENT_KEYS } from '@modules/platform/localization/shipped-keys';

/**
 * The words a person was shown beside a marketing choice, as they stood at that
 * moment. Kept on the choice itself, so a later edit in Admin > Localization can
 * never change what somebody is on record as having agreed to.
 */
export const MARKETING_WORDING_KEYS = {
  SIGNUP: 'privacy.signup.marketingOptIn',
  EMAIL_SWITCH: 'mailPreference.categories.marketing.description',
  WHATSAPP_SWITCH: 'whatsappPreference.categories.marketing.description',
  EMAIL: 'privacy.marketing.email',
  WHATSAPP: 'privacy.marketing.whatsapp',
  PUSH: 'privacy.marketing.push',
} as const;

export type MarketingWordingKey = (typeof MARKETING_WORDING_KEYS)[keyof typeof MARKETING_WORDING_KEYS];

export interface MarketingWording {
  /** The text in the platform's own language. Blank when it could not be read. */
  wording: string;
  /** Fingerprint of that text: two people with the same one read the same words. */
  wording_version: string;
}

export const NO_WORDING: MarketingWording = { wording: '', wording_version: '' };

const VERSION_LENGTH = 12;

export const wordingVersion = (text: string): string =>
  text ? createHash('sha256').update(text).digest('hex').slice(0, VERSION_LENGTH) : '';

/** Never throws: a choice is saved whether or not its words could be read. */
export async function marketingWording(key?: MarketingWordingKey | null): Promise<MarketingWording> {
  if (!key) return NO_WORDING;
  try {
    const [locale, row] = await Promise.all([
      localizationService.defaultLocaleCode(),
      TranslationModel.findOne({ key }).select('values').lean<{ values?: Record<string, string> }>(),
    ]);
    const live = locale ? row?.values?.[locale]?.trim() : '';
    const wording = live || SHIPPED_CLIENT_KEYS[key] || '';
    return { wording, wording_version: wordingVersion(wording) };
  } catch (error) {
    logs.server.warn('marketingConsent', 'wording', { error, key });
    return NO_WORDING;
  }
}
