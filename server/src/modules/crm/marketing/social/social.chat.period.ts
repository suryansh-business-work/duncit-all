import { GraphQLError } from 'graphql';
import { fromZonedTime } from 'date-fns-tz';
import { getAppTimeZone, startOfAppDay } from '@utils/app-time';
import { SocialConversationModel, SocialMessageModel, type SocialConversationDoc, type SocialMessageDoc } from './social.conversation.model';
import type { SocialPlatform } from './social.types';

/**
 * Which chats and which days a summary or an export covers. Days are the
 * admin's own (Settings: time zone), so "today" means the same here as on
 * every screen.
 */
export const CHAT_PERIODS = ['TODAY', 'YESTERDAY', 'LAST_7_DAYS', 'LAST_30_DAYS', 'CUSTOM', 'ALL'] as const;
export type ChatPeriod = (typeof CHAT_PERIODS)[number];

export interface ChatScope {
  platform?: SocialPlatform | null;
  account_id?: string | null;
  conversation_id?: string | null;
}

export interface ChatRange {
  period: ChatPeriod;
  /** CUSTOM only: the first and last day, yyyy-MM-dd. */
  from?: string | null;
  to?: string | null;
}

const DAY_MS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function bad(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

/** Midnight of a yyyy-MM-dd day in the admin's zone. */
function dayStart(day: string | null | undefined, field: string): Date {
  const value = day ?? '';
  const at = DAY.test(value) ? fromZonedTime(`${value}T00:00:00`, getAppTimeZone()) : new Date(Number.NaN);
  if (Number.isNaN(at.getTime())) bad(`${field}: pick a date`);
  return at;
}

/** From (included) and to (not included). */
export function periodOf(range: ChatRange, now = new Date()): { from: Date; to: Date } {
  const today = startOfAppDay(now);
  const tomorrow = new Date(today.getTime() + DAY_MS);
  const back = (days: number) => new Date(tomorrow.getTime() - days * DAY_MS);
  switch (range.period) {
    case 'TODAY':
      return { from: today, to: tomorrow };
    case 'YESTERDAY':
      return { from: back(2), to: today };
    case 'LAST_7_DAYS':
      return { from: back(7), to: tomorrow };
    case 'LAST_30_DAYS':
      return { from: back(30), to: tomorrow };
    case 'ALL':
      return { from: new Date(0), to: tomorrow };
    default: {
      const from = dayStart(range.from, 'from');
      const last = dayStart(range.to, 'to');
      if (last < from) bad('to: the last day is before the first');
      return { from, to: new Date(last.getTime() + DAY_MS) };
    }
  }
}

export interface ChatSlice {
  conversations: Map<string, SocialConversationDoc>;
  /** Oldest first. */
  messages: SocialMessageDoc[];
  /** There were more messages than `limit`; the latest were kept. */
  truncated: boolean;
}

const scopeFilter = (scope: ChatScope): Record<string, unknown> => ({
  ...(scope.platform ? { platform: scope.platform } : {}),
  ...(scope.account_id ? { account_id: scope.account_id } : {}),
  ...(scope.conversation_id ? { _id: scope.conversation_id } : {}),
});

/** The messages of the chats in scope that were sent in the period, at most `limit`; none deleted on the network. */
export async function chatSlice(scope: ChatScope, period: { from: Date; to: Date }, limit: number): Promise<ChatSlice> {
  const conversations = await SocialConversationModel.find(scopeFilter(scope))
    .lean<SocialConversationDoc[]>()
    .catch(() => bad('The conversation is not known'));
  const byId = new Map(conversations.map((conversation) => [String(conversation._id), conversation]));
  const found = await SocialMessageModel.find({
    conversation_id: { $in: [...byId.keys()] },
    sent_at: { $gte: period.from, $lt: period.to },
    deleted_at: null,
    status: { $ne: 'FAILED' },
  })
    .sort({ sent_at: -1 })
    .limit(limit + 1)
    .lean<SocialMessageDoc[]>();
  return { conversations: byId, messages: found.slice(0, limit).reverse(), truncated: found.length > limit };
}

/** Who a chat is with, however much the network told us. */
export const personOf = (conversation: SocialConversationDoc): string =>
  conversation.participant.name || conversation.participant.username || conversation.participant.external_id;
