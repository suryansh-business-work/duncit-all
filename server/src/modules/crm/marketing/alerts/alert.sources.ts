import type { PipelineStage } from 'mongoose';
import { AdRequestModel } from '@modules/ads/ads.model';
import { MarketingSocialCampaignModel } from '../campaigns/social/socialCampaign.model';
import { MarketingRunModel } from '../runs/marketingRun.model';
import { SocialConversationModel, SocialMessageModel } from '../social/social.conversation.model';
import { SocialAccountModel, SocialCommentModel } from '../social/social.model';
import { SocialScheduledPostModel } from '../social/social.publish.model';
import type { SocialPlatform } from '../social/social.types';
import type { Alert, AlertKind } from './alert.types';

/**
 * Everything the bell tells of, read from where it is kept already: nothing is
 * written twice, so an event cannot be told of twice or be missed by a path
 * that forgot to say. Each source gives its own latest events since a time.
 */
export interface Reading {
  since: Date;
  limit: number;
  accounts: ReadonlyMap<string, Account>;
}

export interface Account {
  name: string;
  handle: string;
  external_id: string;
  platform: SocialPlatform;
  health_ok: boolean | null;
  health_checked_at: Date | null;
  health_message: string;
}

const TEXT_MAX = 200;
const shorten = (text: string | null | undefined): string => (text ?? '').trim().slice(0, TEXT_MAX);

const alertOf = (kind: AlertKind, refId: unknown, at: Date, rest: Partial<Omit<Alert, 'id' | 'kind' | 'at' | 'ref_id'>> = {}): Alert => ({
  id: `${kind}:${String(refId)}:${at.getTime()}`,
  kind,
  at,
  ref_id: String(refId),
  platform: null,
  account_name: '',
  who: '',
  text: '',
  ...rest,
});

/** Connecting an account reads its history: only what had just been written when it reached us is news. */
const writtenWithinADay = (field: string) => ({ $gte: [field, { $dateSubtract: { startDate: '$created_at', unit: 'day', amount: 1 } }] });

export async function connectedAccounts(): Promise<Map<string, Account>> {
  const accounts = await SocialAccountModel.find().select('name handle external_id platform health_ok health_checked_at health_message').lean<(Account & { _id: unknown })[]>();
  return new Map(accounts.map((account) => [String(account._id), account]));
}

interface PersonDoc {
  _id: unknown;
  platform: SocialPlatform;
  account_id: string;
  participant: { name?: string; username?: string };
}

const personOf = (conversation: PersonDoc | undefined): string => conversation?.participant.name || conversation?.participant.username || '';

async function messages({ since, limit, accounts }: Reading): Promise<Alert[]> {
  const found = await SocialMessageModel.find({ direction: 'IN', created_at: { $gte: since }, $expr: writtenWithinADay('$sent_at') })
    .sort({ created_at: -1 })
    .limit(limit)
    .select('conversation_id account_id text created_at')
    .lean<{ _id: unknown; conversation_id: string; account_id: string; text: string; created_at: Date }[]>();
  const conversations = await SocialConversationModel.find({ _id: { $in: [...new Set(found.map((message) => message.conversation_id))] } })
    .select('platform participant account_id')
    .lean<PersonDoc[]>();
  const people = new Map(conversations.map((one) => [String(one._id), one]));
  return found.map((message) => {
    const conversation = people.get(message.conversation_id);
    const alert = alertOf('DM', message.conversation_id, message.created_at, {
      platform: conversation?.platform ?? null,
      account_name: accounts.get(message.account_id)?.name ?? '',
      who: personOf(conversation),
      text: shorten(message.text),
    });
    // Two messages in one moment are two events.
    return { ...alert, id: `DM:${String(message._id)}` };
  });
}

interface CommentRow {
  _id: unknown;
  account_id: string;
  platform: SocialPlatform;
  author_id: string;
  author_name: string;
  author_handle: string;
  text: string;
  created_at: Date;
}

/** The account answering under its own post is nobody's news. */
const isOwn = (comment: CommentRow, account: Account | undefined): boolean =>
  account !== undefined && ((comment.author_id !== '' && comment.author_id === account.external_id) || (comment.author_handle !== '' && comment.author_handle.toLowerCase() === account.handle.toLowerCase()));

async function comments({ since, limit, accounts }: Reading): Promise<Alert[]> {
  const found = await SocialCommentModel.find({ created_at: { $gte: since }, $expr: writtenWithinADay('$published_at') })
    .sort({ created_at: -1 })
    .limit(limit)
    .select('account_id platform author_id author_name author_handle text created_at')
    .lean<CommentRow[]>();
  return found
    .filter((comment) => !isOwn(comment, accounts.get(comment.account_id)))
    .map((comment) =>
      alertOf('COMMENT', comment._id, comment.created_at, {
        platform: comment.platform,
        account_name: accounts.get(comment.account_id)?.name ?? '',
        who: comment.author_name || comment.author_handle || '',
        text: shorten(comment.text),
      })
    );
}

/** `text` is why the AI stopped, as social.types.ts names it. */
async function handovers({ since, limit, accounts }: Reading): Promise<Alert[]> {
  const found = await SocialConversationModel.find({ 'ai_reply.paused_at': { $gte: since } })
    .sort({ 'ai_reply.paused_at': -1 })
    .limit(limit)
    .select('platform participant account_id ai_reply.paused_at ai_reply.pause_reason')
    .lean<(PersonDoc & { ai_reply: { paused_at: Date; pause_reason: string | null } })[]>();
  return found.map((conversation) =>
    alertOf('AI_HANDOVER', conversation._id, conversation.ai_reply.paused_at, {
      platform: conversation.platform,
      account_name: accounts.get(conversation.account_id)?.name ?? '',
      who: personOf(conversation),
      text: conversation.ai_reply.pause_reason ?? '',
    })
  );
}

async function approvals({ since, limit }: Reading): Promise<Alert[]> {
  const found = await MarketingRunModel.find({ status: 'AWAITING_APPROVAL', created_at: { $gte: since } })
    .sort({ created_at: -1 })
    .limit(limit)
    .select('name created_at')
    .lean<{ _id: unknown; name: string; created_at: Date }[]>();
  return found.map((run) => alertOf('APPROVAL', run._id, run.created_at, { text: shorten(run.name) }));
}

interface PostRow {
  _id: unknown;
  text: string;
  targets: { platform?: SocialPlatform }[];
  published_at: Date | null;
  updated_at: Date;
}

const postAlert = (kind: AlertKind, post: PostRow, at: Date): Alert => alertOf(kind, post._id, at, { platform: post.targets[0]?.platform ?? null, text: shorten(post.text) });

async function failedPosts({ since, limit }: Reading): Promise<Alert[]> {
  const found = await SocialScheduledPostModel.find({ status: { $in: ['FAILED', 'PARTIAL'] }, updated_at: { $gte: since } })
    .sort({ updated_at: -1 })
    .limit(limit)
    .select('text targets.platform updated_at')
    .lean<PostRow[]>();
  return found.map((post) => postAlert('POST_FAILED', post, post.updated_at));
}

async function publishedPosts({ since, limit }: Reading): Promise<Alert[]> {
  const found = await SocialScheduledPostModel.find({ status: 'PUBLISHED', published_at: { $gte: since } })
    .sort({ published_at: -1 })
    .limit(limit)
    .select('text targets.platform published_at updated_at')
    .lean<PostRow[]>();
  return found.map((post) => postAlert('POST_PUBLISHED', post, post.published_at ?? post.updated_at));
}

interface DeletedRow {
  campaign_id: string;
  channel: SocialPlatform;
  name?: string;
  gone_at: Date;
}

async function deletedPosts({ since, limit }: Reading): Promise<Alert[]> {
  const gone = { 'published.gone_at': { $gte: since } };
  const stages: PipelineStage[] = [
    { $match: gone },
    { $unwind: '$published' },
    { $match: gone },
    { $sort: { 'published.gone_at': -1 } },
    { $limit: limit },
    { $project: { _id: 0, campaign_id: 1, channel: 1, name: 1, gone_at: '$published.gone_at' } },
  ];
  const found = await MarketingSocialCampaignModel.aggregate<DeletedRow>(stages);
  return found.map((post) => alertOf('POST_DELETED', post.campaign_id, post.gone_at, { platform: post.channel, text: shorten(post.name) }));
}

/** An account its daily check found broken, told of once a day until somebody mends it. */
function troubledAccounts({ since, accounts }: Reading): Alert[] {
  return [...accounts].flatMap(([id, account]) => {
    const { health_ok: ok, health_checked_at: at } = account;
    if (ok !== false || !at || at < since) return [];
    return [alertOf('ACCOUNT_TROUBLE', id, at, { platform: account.platform, who: account.name || account.handle, text: shorten(account.health_message) })];
  });
}

async function adRequests({ since, limit }: Reading): Promise<Alert[]> {
  const found = await AdRequestModel.find({ status: 'PENDING', created_at: { $gte: since } })
    .sort({ created_at: -1 })
    .limit(limit)
    .select('brand_name ad_title created_at')
    .lean<{ _id: unknown; brand_name?: string | null; ad_title: string; created_at: Date }[]>();
  return found.map((request) => alertOf('AD_REQUEST', request._id, request.created_at, { who: request.brand_name ?? '', text: shorten(request.ad_title) }));
}

export const ALERT_SOURCES: Readonly<Record<AlertKind, (reading: Reading) => Alert[] | Promise<Alert[]>>> = {
  DM: messages,
  COMMENT: comments,
  AI_HANDOVER: handovers,
  APPROVAL: approvals,
  POST_FAILED: failedPosts,
  POST_PUBLISHED: publishedPosts,
  POST_DELETED: deletedPosts,
  ACCOUNT_TROUBLE: troubledAccounts,
  AD_REQUEST: adRequests,
};
