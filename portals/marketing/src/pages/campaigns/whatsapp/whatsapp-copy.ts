import type { StatusChipColor } from '@duncit/ui';
import type { T } from '../labels';
import type { LinkTracking } from './message/links';

// Every key is written out: the translation gate greps for the literal.

/** What WhatsApp bills a message as. One AiSensy could not name says so: an empty cell would read as free. */
export const categoryLabel = (t: T, category: string): string =>
  new Map([
    ['MARKETING', t('marketing.campaigns.whatsapp.category.marketing')],
    ['UTILITY', t('marketing.campaigns.whatsapp.category.utility')],
    ['AUTHENTICATION', t('marketing.campaigns.whatsapp.category.authentication')],
    ['SERVICE', t('marketing.campaigns.whatsapp.category.service')],
    ['', t('marketing.campaigns.whatsapp.category.unknown')],
  ]).get(category.toUpperCase()) ?? category;

/** How WhatsApp rates the number, in words. */
export const qualityLabel = (t: T, quality: string): string =>
  new Map([
    ['GREEN', t('marketing.campaigns.whatsapp.quality.green')],
    ['YELLOW', t('marketing.campaigns.whatsapp.quality.yellow')],
    ['RED', t('marketing.campaigns.whatsapp.quality.red')],
  ]).get(quality.toUpperCase()) ?? quality;

const QUALITY_COLORS: ReadonlyMap<string, StatusChipColor> = new Map([
  ['GREEN', 'success'],
  ['YELLOW', 'warning'],
  ['RED', 'error'],
]);

export const qualityColor = (quality: string): StatusChipColor => QUALITY_COLORS.get(quality.toUpperCase()) ?? 'default';

/** How much is known of who followed a link. */
export const trackingLabel = (t: T, tracking: LinkTracking): string =>
  ({
    PERSON: t('marketing.campaigns.whatsapp.tracking.person'),
    BUTTON: t('marketing.campaigns.whatsapp.tracking.button'),
  })[tracking];

/** What a button's box asks for: the page one of ours opens, or what stands in any other link. */
export const buttonLabel = (t: T, page: boolean, text: string): string =>
  page ? t('marketing.campaigns.whatsapp.page', { vars: { text } }) : t('marketingWhatsapp.buttonLabel', { vars: { text } });

/** A price per message, in the symbol of the price list: as many decimals as it has, up to four. */
export const pricePerMessage = (value: number, symbol: string, locale: string): string =>
  `${symbol}${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
