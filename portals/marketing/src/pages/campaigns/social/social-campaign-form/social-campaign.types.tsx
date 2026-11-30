import { z } from 'zod';
import type { SocialChannel } from '../../channels';
import type { T } from '../../labels';
import { asCopy, detailsShape, NOW, scheduleProblem, scheduleShape, toScheduleInput, type DetailsValues, type ScheduleValues, type When } from '../../wizard/schema';
import { fromStoredPost, inOrder, newPost, postProblems, toPostInput, type CampaignPostValues } from '../posts/post-values';
import type { SocialCampaignInput, SocialCampaignPost, SocialCampaignSource } from '../queries';

/** The limits the server holds a campaign of posts to. */
export const GOAL_MAX = 200;
export const POSTS_MAX = 30;
export const ACCOUNTS_MAX = 20;

export interface SocialCampaignValues extends DetailsValues, ScheduleValues {
  account_ids: string[];
  goal: string;
  posts: CampaignPostValues[];
  needs_approval: boolean;
}

/**
 * A campaign that can go out. `usable` is the accounts that can be posted to
 * now; null while nobody has said which. A draft is held to less: its name, and
 * that nothing in it is longer than it may be.
 */
export const socialCampaignSchema = (t: T, channel: SocialChannel, usable: ReadonlySet<string> | null) =>
  z
    .object({
      account_ids: z
        .array(z.string())
        .min(1, t('marketing.social.pickAccount'))
        .max(ACCOUNTS_MAX, t('marketing.campaigns.social.accounts.tooMany', { vars: { max: ACCOUNTS_MAX } }))
        .refine((ids) => !usable || ids.every((id) => usable.has(id)), t('marketing.campaigns.social.accounts.unusable')),
      goal: z
        .string()
        .trim()
        .max(GOAL_MAX, t('marketing.campaigns.basics.descriptionLong', { vars: { max: GOAL_MAX } })),
      ...detailsShape(t),
      posts: z
        .array(z.custom<CampaignPostValues>())
        .min(1, t('marketing.campaigns.social.posts.required'))
        .max(POSTS_MAX, t('marketing.campaigns.social.posts.tooMany', { vars: { max: POSTS_MAX } }))
        // What is missing is said on each post.
        .refine((posts) => posts.every((post) => postProblems(t, channel, post).length === 0), t('marketing.campaigns.social.posts.unfinished')),
      needs_approval: z.boolean(),
      ...scheduleShape(),
    })
    .superRefine((values, context) => {
      const schedule = scheduleProblem(t, values, Date.now());
      if (schedule) context.addIssue({ code: 'custom', path: ['at'], message: schedule });
    });

export const blankSocialCampaign = (): SocialCampaignValues => ({ ...NOW, name: '', description: '', goal: '', account_ids: [], posts: [], needs_approval: false });

const isAhead = (at: string | null): at is string => at !== null && Date.parse(at) > Date.now();

type Stored = SocialCampaignSource & { social: NonNullable<SocialCampaignSource['social']> };

/**
 * When a stored campaign is booked for, and when each of its posts is. One that
 * follows the campaign sits in the queue at the campaign's time, so a time there
 * is its own only when somebody has moved it since.
 */
function timesOf({ campaign, social }: Stored) {
  const own = new Set(social.plan.flatMap(({ post_id, scheduled_at }) => (scheduled_at ? [post_id] : [])));
  const follower = social.posts.find((post) => !own.has(post.id) && isAhead(post.scheduled_at));
  const at = (campaign.state === 'SCHEDULED' && follower?.scheduled_at) || '';
  const ownTime = ({ id, scheduled_at }: SocialCampaignPost): string => {
    if (own.has(id)) return scheduled_at ?? '';
    return isAhead(scheduled_at) && scheduled_at !== at ? scheduled_at : '';
  };
  return { schedule: at ? ({ when: 'LATER', at } as const) : {}, ownTime };
}

const isStored = (source: SocialCampaignSource): source is Stored => source.social !== null;

/** A stored campaign, as the form of its network opens it. */
export const fromSocialCampaign =
  (channel: SocialChannel) =>
  (_t: T, source: SocialCampaignSource): SocialCampaignValues => {
    const { name, description } = source.campaign;
    const blank = { ...blankSocialCampaign(), name, description };
    if (!isStored(source)) return blank;
    const { goal, account_ids, needs_approval } = source.social;
    const { schedule, ownTime } = timesOf(source);
    return { ...blank, goal, account_ids, needs_approval, ...schedule, posts: inOrder(source.social).map((post) => fromStoredPost(channel, post, ownTime(post))) };
  };

/** A new campaign written like another: its posts are new ones, and none of them is booked. */
export const copyOfSocialCampaign =
  (channel: SocialChannel) =>
  (t: T, source: SocialCampaignSource): SocialCampaignValues => {
    const copy = asCopy(t, fromSocialCampaign(channel)(t, source));
    return { ...copy, posts: copy.posts.map((post) => newPost({ ...post, id: '', scheduled_at: '' })) };
  };

/** The form as the API takes it: saved and then published, booked or kept, as `when` says. */
export const toSocialInput = (channel: SocialChannel, values: SocialCampaignValues, id: string | undefined, when: When): SocialCampaignInput => ({
  ...(id ? { id } : {}),
  channel,
  name: values.name.trim(),
  description: values.description.trim(),
  goal: values.goal.trim(),
  account_ids: values.account_ids,
  posts: values.posts.map(toPostInput),
  needs_approval: values.needs_approval,
  schedule: toScheduleInput({ when, at: values.at }),
});
