import type { T } from '../labels';
import type { ConsentChannel, ProofSource } from './queries';

export const channelText = (t: T, channel: ConsentChannel): string =>
  channel === 'EMAIL' ? t('marketing.campaigns.consent.channelEmail') : t('marketing.campaigns.consent.channelWhatsapp');

/** Written out so every key is a literal. */
export const proofSourceText = (t: T, source: ProofSource): string =>
  ({
    FORM: t('marketing.campaigns.consent.proofSources.form'),
    EVENT: t('marketing.campaigns.consent.proofSources.event'),
    IN_PERSON: t('marketing.campaigns.consent.proofSources.inPerson'),
    PHONE_CALL: t('marketing.campaigns.consent.proofSources.phoneCall'),
    CHAT: t('marketing.campaigns.consent.proofSources.chat'),
    EMAIL_REPLY: t('marketing.campaigns.consent.proofSources.emailReply'),
    OTHER: t('marketing.campaigns.consent.proofSources.other'),
  })[source];

/** How an answer reached the record. */
export function triggerText(t: T, trigger: string): string {
  const known: Record<string, string> = {
    SIGNUP: t('marketing.campaigns.consent.how.signup'),
    SETTINGS: t('marketing.campaigns.consent.how.settings'),
    SETTINGS_ALL: t('marketing.campaigns.consent.how.settings'),
    UNSUBSCRIBE_LINK: t('marketing.campaigns.consent.how.unsubscribeLink'),
    UNSUBSCRIBE_LINK_ALL: t('marketing.campaigns.consent.how.unsubscribeLink'),
    REPLY_KEYWORD: t('marketing.campaigns.consent.how.replyKeyword'),
    TEAM_RECORDED: t('marketing.campaigns.consent.how.teamRecorded'),
  };
  return known[trigger] ?? t('marketing.campaigns.consent.how.notRecorded');
}
