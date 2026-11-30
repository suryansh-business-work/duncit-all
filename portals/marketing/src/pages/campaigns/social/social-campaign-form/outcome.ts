import type { T } from '../../labels';
import type { SocialCampaignValues } from './social-campaign.types';

/** What the last button does with the posts: keeps them, hands them to a reviewer, sends them out, or puts them in the queue. */
export type Outcome = 'DRAFT' | 'APPROVAL' | 'NOW' | 'BOOKED';

type Planned = Pick<SocialCampaignValues, 'when' | 'at' | 'posts'>;

/** Posts that all have a time of their own are in the queue until then, even when the campaign is for now. */
export function outcomeOf({ when, posts }: Planned, mustBeApproved: boolean): Outcome {
  if (when === 'DRAFT') return 'DRAFT';
  if (mustBeApproved) return 'APPROVAL';
  return when === 'NOW' && posts.some((post) => !post.scheduled_at) ? 'NOW' : 'BOOKED';
}

/** When the first of the posts goes out, once they are in the queue. */
export const firstTime = ({ at, posts }: Planned): Date => new Date(Math.min(...posts.map((post) => Date.parse(post.scheduled_at || at))));

/** The last button, as what it will do. */
export const outcomeLabel = (t: T, outcome: Outcome): string =>
  ({
    DRAFT: t('marketing.campaigns.schedule.draft'),
    APPROVAL: t('marketing.social.sendForApproval'),
    NOW: t('marketing.campaigns.schedule.now'),
    BOOKED: t('marketing.campaigns.schedule.later'),
  })[outcome];

interface Said {
  name: string;
  /** The accounts it goes out on, by name. */
  accounts: string;
  posts: number;
  /** When the first goes out, in words. */
  time: string;
}

type Asked = Exclude<Outcome, 'DRAFT'>;

/** What is asked before it is done. A draft is kept unasked. */
export function questionOf(t: T, outcome: Asked, { name, accounts, posts, time }: Said): { title: string; message: string } {
  const copy: Record<Asked, { title: string; message: string }> = {
    APPROVAL: {
      title: t('marketing.campaigns.social.launch.approvalTitle', { count: posts, vars: { n: posts } }),
      message: t('marketing.campaigns.social.launch.approvalText', { vars: { name } }),
    },
    NOW: {
      title: t('marketing.campaigns.social.launch.nowTitle', { count: posts, vars: { n: posts } }),
      message: t('marketing.campaigns.social.launch.nowText', { vars: { name, accounts } }),
    },
    BOOKED: {
      title: t('marketing.campaigns.social.launch.laterTitle', { count: posts, vars: { n: posts } }),
      message: t('marketing.campaigns.social.launch.laterText', { vars: { name, accounts, time } }),
    },
  };
  return copy[outcome];
}

/** What is said once it is done. */
export const doneText = (t: T, outcome: Outcome, time: string): string =>
  ({
    DRAFT: t('marketing.campaigns.launch.saved'),
    APPROVAL: t('marketing.social.sentForApproval'),
    NOW: t('marketing.campaigns.launch.started'),
    BOOKED: t('marketing.campaigns.launch.booked', { vars: { time } }),
  })[outcome];
