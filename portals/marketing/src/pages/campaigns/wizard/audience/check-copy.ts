import type { CampaignChannel } from '../../channels';
import type { T } from '../../labels';
import type { CampaignAudienceCheck } from '../../queries';
import type { AudienceProblem } from './useAudienceGate';

/** "1,284 people", in the reader's language. */
export const peopleText = (t: T, count: number, n: string): string => t('marketing.campaigns.people', { count, vars: { n } });

/** "912 can get this email", as the channel says it. */
function canGet(t: T, channel: CampaignChannel, count: number, n: string): string {
  const options = { count, vars: { n } };
  switch (channel) {
    case 'EMAIL':
      return t('marketing.campaigns.check.canGetEmail', options);
    case 'WHATSAPP':
      return t('marketing.campaigns.check.canGetWhatsapp', options);
    case 'NOTIFICATION':
      return t('marketing.campaigns.check.canGetNotification', options);
    case 'POPUP':
      return t('marketing.campaigns.check.canSeePopup', options);
    default:
      return t('marketing.campaigns.check.canSeeStatus', options);
  }
}

type Counts = Pick<CampaignAudienceCheck, 'total' | 'reachable'>;

/** The answer in one sentence: how many were picked, how many it reaches and how many it leaves out. */
export function checkSentence(t: T, channel: CampaignChannel, { total, reachable }: Counts, show: (value: number) => string): string {
  const picked = t('marketing.campaigns.check.picked', { vars: { people: peopleText(t, total, show(total)) } });
  const reached = canGet(t, channel, reachable, show(reachable));
  const left = total - reachable;
  if (left === 0) return `${picked} ${reached}`;
  return `${picked} ${reached} ${t('marketing.campaigns.check.leftOut', { count: left, vars: { n: show(left) } })}`;
}

/** Why the step cannot be left yet. */
export const problemText = (t: T, problem: AudienceProblem): string =>
  ({
    CHECKING: t('marketing.campaigns.check.wait'),
    FAILED: t('marketing.campaigns.check.askAgain'),
    NOBODY: t('marketing.campaigns.check.nobodyNext'),
    NOT_AGREED: t('marketing.campaigns.check.agreeFirst'),
  })[problem];
