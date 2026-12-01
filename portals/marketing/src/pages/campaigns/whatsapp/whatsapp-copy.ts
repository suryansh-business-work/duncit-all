import type { StatusChipColor } from '@duncit/ui';
import type { T } from '../labels';
import type { CampaignNumbers } from '../rates';
import type { LinkTracking } from './message/links';
import type { WhatsappWallet } from './queries';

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
    ['UNKNOWN', t('marketing.campaigns.whatsapp.quality.unknown')],
  ]).get(quality.toUpperCase()) ?? quality;

/** How many people may be written to in 24 hours: a count only when the limit is known to be one. */
export function dailyLimitLabel(t: T, numbers: Pick<CampaignNumbers, 'count'>, { daily_limit, daily_limit_state }: Pick<WhatsappWallet, 'daily_limit' | 'daily_limit_state'>): string {
  if (daily_limit !== null) return numbers.count(daily_limit);
  return (
    new Map([
      ['UNLIMITED', t('marketing.campaigns.whatsapp.wallet.unlimited')],
      ['NOT_SET', t('marketing.campaigns.whatsapp.wallet.limitNotSet')],
    ]).get(daily_limit_state) ?? t('marketing.campaigns.whatsapp.wallet.limitUnknown')
  );
}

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

/** Whether people with no name on record get a campaign. */
export const unnamedText = (t: T, included: boolean): string =>
  included ? t('marketing.campaigns.whatsapp.unnamed.included') : t('marketing.campaigns.whatsapp.unnamed.leftOut');

/** What a variable holds, in words; one the server has since added goes by its own name. */
export const variableLabel = (t: T, name: string): string =>
  new Map([
    ['first_name', t('marketing.campaigns.whatsapp.variable.firstName')],
    ['last_name', t('marketing.campaigns.whatsapp.variable.lastName')],
    ['full_name', t('marketing.campaigns.whatsapp.variable.fullName')],
    ['record_name', t('marketing.campaigns.whatsapp.variable.recordName')],
    ['city', t('marketing.campaigns.whatsapp.variable.city')],
    ['area', t('marketing.campaigns.whatsapp.variable.area')],
    ['state', t('marketing.campaigns.whatsapp.variable.state')],
  ]).get(name) ?? name;

/** A price per message, in the symbol of the price list: as many decimals as it has, up to four. */
export const pricePerMessage = (value: number, symbol: string, locale: string): string =>
  `${symbol}${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
