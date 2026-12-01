import type { Translate } from '@duncit/shell';
import { APPROVALS_PATH, COMMENTS_PATH, DM_PATH, SOCIAL_ACCOUNTS_PATH, dmPath } from '../../lib/routes';
import { campaignPath } from '../../pages/campaigns/channels';
import { PAUSE_LABEL } from '../../pages/direct-messages/copy';
import { PLATFORM_LABEL } from '../../pages/social-accounts-page/copy';
import type { SocialAiPause } from '../../pages/inbox-page/dm.queries';
import type { MarketingAlert, MarketingAlertKind } from './queries';

/** The bell's kinds mapped to their Localization keys, written out in full so the translation gate can see each one is used. */
export const KIND_LABEL: Record<MarketingAlertKind, string> = {
  DM: 'marketing.alerts.kindDm',
  COMMENT: 'marketing.alerts.kindComment',
  AI_HANDOVER: 'marketing.alerts.kindAiHandover',
  APPROVAL: 'marketing.alerts.kindApproval',
  POST_FAILED: 'marketing.alerts.kindPostFailed',
  POST_PUBLISHED: 'marketing.alerts.kindPostPublished',
  POST_DELETED: 'marketing.alerts.kindPostDeleted',
  ACCOUNT_TROUBLE: 'marketing.alerts.kindAccountTrouble',
  AD_REQUEST: 'marketing.alerts.kindAdRequest',
};

const TITLE: Record<MarketingAlertKind, string> = {
  DM: 'marketing.alerts.dm',
  COMMENT: 'marketing.alerts.comment',
  AI_HANDOVER: 'marketing.alerts.aiHandover',
  APPROVAL: 'marketing.alerts.approval',
  POST_FAILED: 'marketing.alerts.postFailed',
  POST_PUBLISHED: 'marketing.alerts.postPublished',
  POST_DELETED: 'marketing.alerts.postDeleted',
  ACCOUNT_TROUBLE: 'marketing.alerts.accountTrouble',
  AD_REQUEST: 'marketing.alerts.adRequest',
};

/** What only a manager decides on, so only a manager is told of. */
export const MANAGER_KINDS: ReadonlySet<MarketingAlertKind> = new Set<MarketingAlertKind>(['APPROVAL', 'AD_REQUEST']);

const networkOf = ({ platform }: MarketingAlert, t: Translate): string => (platform ? t(PLATFORM_LABEL[platform]) : '');

export const alertTitle = (alert: MarketingAlert, t: Translate): string =>
  t(TITLE[alert.kind], { vars: { who: alert.who || t('marketing.alerts.someone'), network: networkOf(alert, t) } });

const isPause = (reason: string): reason is SocialAiPause => reason in PAUSE_LABEL;

/** The person's own words, or why the AI stopped. A message with no words was a file. */
export function alertText({ kind, text }: MarketingAlert, t: Translate): string {
  if (kind === 'AI_HANDOVER') return isPause(text) ? t(PAUSE_LABEL[text]) : '';
  return text || (kind === 'DM' ? t('marketing.alerts.attachment') : '');
}

/** Which of our accounts it is on, where it is on one. */
export function alertPlace(alert: MarketingAlert, t: Translate): string {
  const network = networkOf(alert, t);
  return alert.account_name ? t('marketing.alerts.onAccount', { vars: { network, account: alert.account_name } }) : network;
}

const CALENDAR_PATH = '/publish/calendar';
const ADS_PATH = '/ads-approvals';

/** The page where the event is dealt with. */
export function alertPath({ kind, platform, ref_id: ref }: MarketingAlert): string {
  switch (kind) {
    case 'DM':
    case 'AI_HANDOVER':
      return platform ? dmPath(platform, ref) : DM_PATH;
    case 'COMMENT':
      return COMMENTS_PATH;
    case 'APPROVAL':
      return APPROVALS_PATH;
    case 'POST_DELETED':
      return platform ? campaignPath(platform, ref) : CALENDAR_PATH;
    case 'ACCOUNT_TROUBLE':
      return SOCIAL_ACCOUNTS_PATH;
    case 'AD_REQUEST':
      return ADS_PATH;
    default:
      return CALENDAR_PATH;
  }
}
