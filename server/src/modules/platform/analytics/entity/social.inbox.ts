import { subDays } from 'date-fns';
import { SocialCommentModel } from '@modules/crm/marketing/social/social.model';
import { SocialConversationModel, SocialMessageModel } from '@modules/crm/marketing/social/social.conversation.model';
import { SocialAutoReplyModel } from '@modules/crm/marketing/social/social.autoReply.model';
import type { SocialInboxStatus, SocialSentiment } from '@modules/crm/marketing/social/social.types';
import { inEitherPeriod, inRange, type AnalyticsWindow } from './window';
import { perDay, sumBy, type CountRow, type PeriodDayKey } from './aggregates';

/** What the Social Media analytics page reads of direct messages, comments and the replies sent by themselves. */

export interface MessageDay {
  _id: PeriodDayKey;
  received: number;
  replies: number;
}

/**
 * Messages of either period, as a chat's own page counts them: none we deleted,
 * none a network refused. A message is stored after it was sent, so the indexed
 * `created_at` bounds the read and `sent_at` says which day it belongs to.
 */
const messagesOf = (window: AnalyticsWindow) => ({
  $match: {
    direction: { $in: ['IN', 'OUT'] },
    created_at: { $gte: subDays(window.prevFrom, 1) },
    deleted_at: null,
    status: { $ne: 'FAILED' },
    ...inEitherPeriod('sent_at', window),
  },
});

const isDirection = (direction: string) => ({ $sum: { $cond: [{ $eq: ['$direction', direction] }, 1, 0] } });

export const messageDays = (window: AnalyticsWindow) =>
  SocialMessageModel.aggregate<MessageDay>([
    messagesOf(window),
    ...perDay('sent_at', window, { received: isDirection('IN'), replies: isDirection('OUT') }),
  ]);

export interface ReplyWaits {
  /** True for the chosen period, false for the one it is compared with. */
  _id: boolean;
  waits: number[];
}

/**
 * How long each person waited: from their last message to our next one in the
 * same chat, when both fall in one period. Replies sent by themselves count too.
 */
export const loadReplyWaits = (window: AnalyticsWindow) =>
  SocialMessageModel.aggregate<ReplyWaits>([
    messagesOf(window),
    { $set: { current: { $gte: ['$sent_at', window.from] } } },
    {
      $setWindowFields: {
        partitionBy: { chat: '$conversation_id', current: '$current' },
        sortBy: { sent_at: 1 },
        output: {
          direction_before: { $shift: { output: '$direction', by: -1 } },
          sent_before: { $shift: { output: '$sent_at', by: -1 } },
        },
      },
    },
    { $match: { direction: 'OUT', direction_before: 'IN' } },
    { $group: { _id: '$current', waits: { $push: { $subtract: ['$sent_at', '$sent_before'] } } } },
  ]);

/** Chats with a message nobody has read, counted as the Direct Messages pages count them. */
export const countUnreadChats = () => SocialConversationModel.countDocuments({ unread_count: { $gt: 0 } });

export const commentDays = (window: AnalyticsWindow, ids: readonly string[]) =>
  SocialCommentModel.aggregate<CountRow>([{ $match: { account_id: { $in: ids } } }, ...perDay('published_at', window)]);

export interface CommentMix {
  _id: { status: SocialInboxStatus; sentiment: SocialSentiment | null };
  count: number;
}

/** The period's comments by where each stands now and how the AI read it; no sentiment until it was read. */
export const commentMix = (from: Date, to: Date, ids: readonly string[]) =>
  SocialCommentModel.aggregate<CommentMix>([
    { $match: { account_id: { $in: ids }, published_at: inRange(from, to) } },
    { $group: { _id: { status: '$status', sentiment: '$ai_sentiment' }, count: { $sum: 1 } } },
  ]);

export const commentsByStatus = (mix: readonly CommentMix[]) =>
  sumBy(
    mix,
    (row) => row._id.status,
    (row) => row.count
  );

export const commentsByFeeling = (mix: readonly CommentMix[]) =>
  sumBy(
    mix,
    (row) => row._id.sentiment ?? 'none',
    (row) => row.count
  );

/** Replies that went out by themselves: in a chat (a rule, or the AI answering it) and on a comment. */
export async function autoReplyDays(window: AnalyticsWindow, ids: readonly string[]): Promise<CountRow[]> {
  const account = { account_id: { $in: ids } };
  const [chats, comments] = await Promise.all([
    SocialAutoReplyModel.aggregate<CountRow>([{ $match: { ...account, status: 'SENT' } }, ...perDay('created_at', window)]),
    SocialCommentModel.aggregate<CountRow>([
      { $match: { ...account, 'automation.action': 'REPLY', 'automation.state': 'DONE' } },
      ...perDay('automation.decided_at', window),
    ]),
  ]);
  return [...chats, ...comments];
}
