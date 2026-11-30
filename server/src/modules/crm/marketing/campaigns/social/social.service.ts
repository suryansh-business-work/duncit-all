import crypto from 'node:crypto';
import { isValidObjectId } from 'mongoose';
import type { AuthUser } from '@context';
import { hasRole } from '@middleware/rbac';
import { SocialAccountModel } from '../../social/social.model';
import { PUBLISH_ROLES } from '../../social/social.publish.roles';
import { campaignSettings } from '../campaignSettings.service';
import { utmFor } from '../campaignUtm';
import type { SocialChannel } from '../campaign.types';
import { NETWORK } from './social.figures';
import { bad, notFound } from '../campaign.input';
import { parseCampaign, type CampaignFields, type SocialCampaignInput, type WrittenPost } from './social.input';
import { checkLaunches, launchesOf, removePosts, retryPosts, sendLaunches, withdrawPosts, writePosts, type Launch } from './social.posts';
import { followPosts } from './social.refresh';
import { MarketingSocialCampaignModel, type CampaignAccount, type SocialCampaignDoc, type SocialCampaignStatus } from './socialCampaign.model';

/** Writing a campaign of posts, sending it, calling it off and trying it again. */

const EDITABLE: readonly SocialCampaignStatus[] = ['DRAFT', 'SCHEDULED'];
const ON_ITS_WAY: readonly SocialCampaignStatus[] = ['SCHEDULED', 'SENDING'];
const REMOVABLE: ReadonlySet<SocialCampaignStatus> = new Set(['DRAFT', 'CANCELLED', 'FAILED']);
const RETRYABLE: ReadonlySet<SocialCampaignStatus> = new Set(['PARTIAL', 'FAILED']);

export async function socialCampaignById(campaignId: string): Promise<SocialCampaignDoc> {
  const doc = await MarketingSocialCampaignModel.findOne({ campaign_id: campaignId }).lean<SocialCampaignDoc>();
  if (!doc) throw notFound();
  return doc;
}

/** Whoever may not send a post out alone may not send a campaign of them out alone either. */
const mustBeApproved = (asked: boolean, by: AuthUser): boolean => asked || !hasRole(by, PUBLISH_ROLES);

/** The chosen accounts, all of them connected and on the campaign's network. */
async function accountsOf(channel: SocialChannel, ids: readonly string[]): Promise<CampaignAccount[]> {
  const found = ids.every((id) => isValidObjectId(id)) ? await SocialAccountModel.find({ _id: { $in: ids }, platform: channel }).select('name handle followers').lean() : [];
  if (found.length !== ids.length) throw bad(`Pick connected ${NETWORK[channel]} accounts only`, 'account_ids');
  return found.map((account) => ({ account_id: String(account._id), name: account.name || account.handle || NETWORK[channel], followers: account.followers }));
}

const nameOf = (accounts: readonly CampaignAccount[]): string => accounts.map((account) => account.name).join(', ');

type Stored = CampaignFields & { audience_name: string };

const createCampaign = async (fields: Stored, by: AuthUser): Promise<SocialCampaignDoc> => {
  const made = await MarketingSocialCampaignModel.create({ ...fields, campaign_id: crypto.randomUUID(), created_by: by.id });
  return made.toObject();
};

/** A saved campaign, open for changes. It is a draft until it is launched again. */
async function reopen(campaignId: string, fields: Stored): Promise<SocialCampaignDoc> {
  const opened = await MarketingSocialCampaignModel.findOneAndUpdate(
    { campaign_id: campaignId, channel: fields.channel, status: { $in: EDITABLE } },
    { $set: { ...fields, status: 'DRAFT' } },
    { new: true }
  ).lean<SocialCampaignDoc>();
  if (opened) return opened;
  const { channel } = await socialCampaignById(campaignId);
  if (channel !== fields.channel) throw bad('A campaign stays on its network. Make another one for this network.', 'channel');
  throw bad('That campaign has started and cannot be changed');
}

/** The campaign as its posts now have it. */
async function followed(campaignId: string): Promise<SocialCampaignDoc> {
  await followPosts(await socialCampaignById(campaignId));
  return socialCampaignById(campaignId);
}

async function discard(doc: SocialCampaignDoc): Promise<void> {
  await removePosts(doc.campaign_id);
  await MarketingSocialCampaignModel.deleteOne({ _id: doc._id });
}

/** Save its posts. A new campaign that could not be written down is not left behind empty, and an older one is where its posts are. */
async function savePosts(doc: SocialCampaignDoc, posts: readonly WrittenPost[], isNew: boolean, by: AuthUser): Promise<void> {
  try {
    const plan = await writePosts(doc, posts, by.id);
    await MarketingSocialCampaignModel.updateOne({ _id: doc._id }, { $set: { plan } });
  } catch (error) {
    await (isNew ? discard(doc) : followed(doc.campaign_id));
    throw error;
  }
}

/** Save what was written, as drafts. A campaign can be changed until any of it goes out. */
export async function saveSocialCampaign(input: SocialCampaignInput, by: AuthUser): Promise<SocialCampaignDoc> {
  const { fields, posts } = parseCampaign(input);
  const accounts = await accountsOf(fields.channel, fields.account_ids);
  const stored = { ...fields, needs_approval: mustBeApproved(fields.needs_approval, by), audience_name: nameOf(accounts) };
  const doc = input.id ? await reopen(input.id, stored) : await createCampaign(stored, by);
  await savePosts(doc, posts, !input.id, by);
  return followed(doc.campaign_id);
}

/** When the campaign is for: its earliest post's time, or null when any of it goes now. */
function plannedTime(launches: readonly Launch[]): Date | null {
  const times = launches.flatMap((launch) => (launch.at ? [launch.at.getTime()] : []));
  return times.length === launches.length ? new Date(Math.min(...times)) : null;
}

/** Send a campaign out, now or at a time. Every post is checked before the first leaves. */
export async function launchSocialCampaign(campaignId: string, at: Date | null, by: AuthUser): Promise<void> {
  const doc = await socialCampaignById(campaignId);
  if (!EDITABLE.includes(doc.status)) throw bad('That campaign has already started');
  if (doc.account_ids.length === 0) throw bad('Pick at least one account', 'account_ids');
  const accounts = await accountsOf(doc.channel, doc.account_ids);
  const now = new Date();
  const needs_approval = mustBeApproved(doc.needs_approval, by);
  const launches = await launchesOf(doc, at, needs_approval, now);
  if (launches.length === 0) throw bad('Write at least one post', 'posts');
  await checkLaunches(launches, by.id);
  const { utm_enabled } = await campaignSettings();
  const launched = await MarketingSocialCampaignModel.findOneAndUpdate(
    { _id: doc._id, status: { $in: EDITABLE } },
    {
      $set: {
        // Its posts say where it is from here; until they are in the queue it is waiting.
        status: 'SCHEDULED',
        scheduled_at: plannedTime(launches),
        needs_approval,
        accounts,
        audience_name: nameOf(accounts),
        utm: utm_enabled ? utmFor(doc.channel, doc.name, doc.campaign_id) : null,
        error: null,
      },
    },
    { new: true }
  );
  if (!launched) throw bad('That campaign has already started');
  await sendLaunches(launches, by.id);
  await followed(campaignId);
}

/** Move a campaign out of one of these states, or say why it cannot be. */
async function leave(campaignId: string, from: readonly SocialCampaignStatus[], status: SocialCampaignStatus, refusal: string): Promise<void> {
  const moved = await MarketingSocialCampaignModel.updateOne({ campaign_id: campaignId, status: { $in: from } }, { $set: { status, sent_at: new Date() } });
  if (moved.matchedCount > 0) return;
  await socialCampaignById(campaignId);
  throw bad(refusal);
}

/** Call it off: whatever has not gone out is a draft again, and stays one. */
export async function cancelSocialCampaign(campaignId: string, by: AuthUser): Promise<void> {
  await leave(campaignId, ON_ITS_WAY, 'CANCELLED', 'Only a campaign that has not finished can be cancelled');
  await withdrawPosts(campaignId, by.id);
  await followed(campaignId);
}

/** Try the accounts that failed again; the ones it is out on are left alone. */
export async function retrySocialCampaign(campaignId: string, by: AuthUser): Promise<void> {
  const doc = await socialCampaignById(campaignId);
  if (!RETRYABLE.has(doc.status)) throw bad('Only a campaign that failed somewhere can be tried again');
  if ((await retryPosts(campaignId, by.id)) === 0) throw bad('There is nothing left to try again');
  await followed(campaignId);
}

/** Delete a campaign nobody saw. One that went out is part of what the account posted, and stays. */
export async function removeSocialCampaign(campaignId: string): Promise<void> {
  // One of its posts may have gone out from the calendar since it was last looked at.
  const doc = await followed(campaignId);
  if (!REMOVABLE.has(doc.status) || doc.published.length > 0) throw bad('A campaign that went out is kept. Only one that did not can be deleted.');
  await discard(doc);
}
