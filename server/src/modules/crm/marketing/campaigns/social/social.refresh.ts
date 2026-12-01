import { shortLinkPolicyService } from '../../shortLinkPolicy.service';
import { SocialScheduledPostModel } from '../../social/social.publish.model';
import { campaignSettings } from '../campaignSettings.service';
import { DAY_MS } from '../campaign.types';
import { linkTotals } from './social.clicks';
import { note } from './social.record';
import { errorOf, failedCount, holdReason, newlyOut, statusOf, timesOf, type CampaignPost } from './social.state';
import type { SocialCampaignDoc } from './socialCampaign.model';

/** Bringing a campaign up to date with its posts and its links. */

const POST_FIELDS = 'text media_url media_type post_type status scheduled_at published_at review_note targets';

export const postsOf = (campaignId: string): Promise<CampaignPost[]> =>
  SocialScheduledPostModel.find({ campaign_id: campaignId }).select(POST_FIELDS).sort({ _id: 1 }).lean<CampaignPost[]>().exec();

/** Where its posts are now is where it is. Called off in the meantime, it stays called off. */
export async function followPosts(doc: SocialCampaignDoc, now = new Date()): Promise<void> {
  const posts = await postsOf(doc.campaign_id);
  const added = newlyOut(doc.published, posts, now);
  const published = [...doc.published, ...added];
  const status = statusOf({ status: doc.status, published }, posts, now);
  await note([
    ...added.map((one) => ({
      filter: { _id: doc._id, published: { $not: { $elemMatch: { post_id: one.post_id, account_id: one.account_id } } } },
      update: { $push: { published: one } },
    })),
    {
      filter: { _id: doc._id, status: doc.status },
      update: {
        $set: {
          ...timesOf(doc, status, published, now),
          status,
          scheduled_at: status === 'DRAFT' ? null : doc.scheduled_at,
          sent_count: published.length,
          failed_count: failedCount(posts),
          error: errorOf(posts),
          hold_reason: holdReason(posts),
        },
      },
    },
  ]);
}

/** Since when every click is still kept. What was counted of an older campaign stands: counting it again would count fewer. */
export async function clicksKeptSince(now: Date): Promise<Date> {
  const { retention_days } = await shortLinkPolicyService.rules();
  return new Date(now.getTime() - retention_days * DAY_MS);
}

/** What its links brought so far. */
export async function readLinks(doc: SocialCampaignDoc, now: Date): Promise<void> {
  const { attribution_days } = await campaignSettings();
  const totals = await linkTotals(doc.links.map((link) => link.short_link_id), attribution_days);
  const perLink = [...totals.byLink].map(([id, counts]) => ({
    filter: { _id: doc._id, 'links.short_link_id': id },
    update: { $set: Object.fromEntries(Object.entries(counts).map(([field, value]) => [`links.$.${field}`, value])) },
  }));
  const { clicks, people, conversions, revenue } = totals;
  const sums = { click_count: clicks, unique_click_count: people, conversions, revenue, conversions_at: now };
  await note([...perLink, { filter: { _id: doc._id }, update: { $set: sums } }]);
}
