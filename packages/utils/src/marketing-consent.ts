import type { CommTranslate } from './comm-preference';

/** Offers and news, channel by channel — the words and rules mWeb and the native app share. */

export type MarketingChannel = 'EMAIL' | 'WHATSAPP' | 'PUSH';

export interface MarketingConsentState {
  channel: MarketingChannel;
  /** False when there is no address or number to write to. */
  reachable: boolean;
  enabled: boolean;
  /** Said yes themselves. A channel that was on from before they were asked is enabled and not agreed. */
  agreed: boolean;
  agreed_at?: string | null;
}

/** The sentence a yes on this channel agrees to: the server keeps the same key's text as the proof. */
export function marketingConsentSentence(t: CommTranslate, channel: MarketingChannel): string {
  const sentences: Record<MarketingChannel, string> = {
    EMAIL: t('privacy.marketing.email'),
    WHATSAPP: t('privacy.marketing.whatsapp'),
    PUSH: t('privacy.marketing.push'),
  };
  return sentences[channel];
}

/** On, with no yes on record: the one state that asks them to answer. */
export const needsMarketingAnswer = (row: MarketingConsentState): boolean => row.reachable && row.enabled && !row.agreed;

/** Whether any channel is still waiting for their yes or no: when to ask them. */
export const asksForMarketingAnswer = (rows: readonly MarketingConsentState[] | null | undefined): boolean =>
  rows?.some(needsMarketingAnswer) ?? false;

/** The line under the sentence. Empty when the switch already says everything. */
export function marketingConsentNote(t: CommTranslate, row: MarketingConsentState, formatDate: (iso: string) => string): string {
  if (!row.reachable) return row.channel === 'EMAIL' ? t('privacy.marketing.noEmail') : t('privacy.marketing.noNumber');
  if (needsMarketingAnswer(row)) return t('privacy.marketing.notAsked');
  return row.agreed && row.agreed_at ? t('privacy.marketing.agreedOn', { vars: { date: formatDate(row.agreed_at) } }) : '';
}
