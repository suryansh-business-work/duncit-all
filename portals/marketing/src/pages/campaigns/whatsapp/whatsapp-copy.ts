import type { T } from '../labels';
import type { CampaignNumbers } from '../rates';
import type { LinkTracking } from './message/links';
import type { WhatsappCampaignFailure, WhatsappWallet } from './queries';

// Every key is written out: the translation gate greps for the literal.

/** What a message is billed as and the number's quality: the same words as the Communications wallet (shared). */
export { categoryLabel, qualityColor, qualityLabel } from '@duncit/whatsapp-groups';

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

/** Why WhatsApp refused messages, in plain words; its own when the code is not one with a known meaning. */
export const failureLabel = (t: T, { code, reason }: Pick<WhatsappCampaignFailure, 'code' | 'reason'>): string =>
  new Map([
    ['130429', t('marketing.campaigns.whatsapp.failures.c130429')],
    ['130472', t('marketing.campaigns.whatsapp.failures.c130472')],
    ['131026', t('marketing.campaigns.whatsapp.failures.c131026')],
    ['131030', t('marketing.campaigns.whatsapp.failures.c131030')],
    ['131042', t('marketing.campaigns.whatsapp.failures.c131042')],
    ['131047', t('marketing.campaigns.whatsapp.failures.c131047')],
    ['131048', t('marketing.campaigns.whatsapp.failures.c131048')],
    ['131049', t('marketing.campaigns.whatsapp.failures.c131049')],
    ['131050', t('marketing.campaigns.whatsapp.failures.c131050')],
    ['132000', t('marketing.campaigns.whatsapp.failures.c132000')],
    ['132001', t('marketing.campaigns.whatsapp.failures.c132001')],
    ['132015', t('marketing.campaigns.whatsapp.failures.c132015')],
    ['132016', t('marketing.campaigns.whatsapp.failures.c132016')],
  ]).get(code) ?? (reason || t('marketing.campaigns.whatsapp.failures.unknown'));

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
