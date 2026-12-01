import type { T } from '../../labels';
import type { When } from '../../wizard/schema';
import type { WhatsappEstimate, WhatsappRates } from '../queries';
import type { Money } from './useMoney';

/** How the rates were learned, and when. */
export function ratesText(t: T, { source, updated_at }: Pick<WhatsappRates, 'source' | 'updated_at'>, formatDateTime: (time: string) => string): string {
  if (!updated_at) return t('marketing.campaigns.whatsapp.rates.never');
  const vars = { time: formatDateTime(updated_at) };
  return source === 'AISENSY' ? t('marketing.campaigns.whatsapp.rates.billed', { vars }) : t('marketing.campaigns.whatsapp.rates.typed', { vars });
}

/** Whether it may not start now: the wallet cannot pay for it, and Campaign Settings say it must. */
export const isBlocked = (estimate: WhatsappEstimate | null, when: When, strict: boolean): boolean => strict && when === 'NOW' && estimate?.enough === false;

/** What a wallet that cannot pay for it means, for what was chosen. */
function consequence(t: T, when: When, strict: boolean): string {
  if (when === 'DRAFT') return '';
  if (!strict) return t('marketing.campaigns.whatsapp.cost.someFail');
  return when === 'NOW' ? t('marketing.campaigns.whatsapp.cost.cannotStart') : t('marketing.campaigns.whatsapp.cost.pausesLater');
}

/** That the wallet cannot pay for it, and what happens then; nothing when it can, or nobody could read it. */
export function shortText(t: T, { enough, balance_after, total, wallet }: WhatsappEstimate, money: Money, when: When, strict: boolean): string {
  if (enough !== false || balance_after === null) return '';
  const vars = { balance: money.amount(wallet.balance), total: money.amount(total), missing: money.amount(-balance_after) };
  return `${t('marketing.campaigns.whatsapp.cost.short', { vars })} ${consequence(t, when, strict)}`.trim();
}

/** What it costs, for the question before it is sent; nothing when that is not known. */
export const costNote = (t: T, total: string): string => t('marketing.campaigns.whatsapp.cost.note', { vars: { total } });
