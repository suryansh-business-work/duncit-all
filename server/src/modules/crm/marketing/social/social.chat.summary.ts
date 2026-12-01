import { GraphQLError } from 'graphql';
import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { appDate } from '@utils/app-time';
import { ownerNamesOf } from '../userNames';
import { askForJson, stringList, text } from './social.llm';
import { CHAT_PERIODS, chatSlice, periodOf, personOf, type ChatRange, type ChatScope, type ChatSlice } from './social.chat.period';
import { SOCIAL_PLATFORMS, type SocialPlatform } from './social.types';

/**
 * "AI review" of the chats of a day or any dates: what people talked about,
 * what they asked and complained of, the chats worth acting on, what is still
 * owed a follow-up and the plan for tomorrow. Each one is kept, so a review
 * read today can be read again next week without paying for it twice. Both
 * turns come from the AI Library (social.chat.summary).
 */
const hotChatSchema = new Schema(
  { conversation_id: { type: String, required: true }, person: { type: String, default: '' }, why: { type: String, default: '' } },
  { _id: false }
);

const summarySchema = new Schema(
  {
    platform: { type: String, enum: [...SOCIAL_PLATFORMS, null], default: null, index: true },
    account_id: { type: String, default: '' },
    conversation_id: { type: String, default: '', index: true },
    period: { type: String, enum: CHAT_PERIODS, required: true },
    from: { type: Date, required: true },
    to: { type: Date, required: true },
    conversations: { type: Number, required: true },
    messages: { type: Number, required: true },
    overview: { type: String, required: true },
    highlights: { type: [String], default: [] },
    questions: { type: [String], default: [] },
    complaints: { type: [String], default: [] },
    hot_chats: { type: [hotChatSchema], default: [] },
    follow_ups: { type: [String], default: [] },
    tomorrow_plan: { type: [String], default: [] },
    created_by: { type: String, required: true },
    created_at: { type: Date, default: Date.now, required: true },
  }
);
summarySchema.index({ created_at: -1 });

export type SocialChatSummaryDoc = InferSchemaType<typeof summarySchema> & { _id: Types.ObjectId };
export const SocialChatSummaryModel = model('SocialChatSummary', summarySchema);

export interface ChatSummaryInput extends ChatScope, ChatRange {}

const MAX_MESSAGES = 600;
const MAX_CHARS = 30_000;
const MAX_LISTED = 50;
const DEFAULT_LISTED = 10;

/** The chats as the AI reads them: each under its id and person, the latest kept when there is too much. */
function transcript(slice: ChatSlice): string {
  const groups = new Map<string, string[]>();
  for (const message of slice.messages) {
    const lines = groups.get(message.conversation_id) ?? [];
    const files = message.attachments.map((file) => `[${file.type}]`).join(' ');
    lines.push(`${message.direction === 'IN' ? 'Person' : 'Us'}: ${[message.text, files].filter(Boolean).join(' ')}`);
    groups.set(message.conversation_id, lines);
  }
  const chats = [...slice.conversations.entries()]
    .filter(([id]) => groups.has(id))
    .map(([id, conversation]) => `### ${id} · ${conversation.platform} · ${personOf(conversation)}\n${(groups.get(id) as string[]).join('\n')}`);
  return chats.join('\n\n').slice(-MAX_CHARS);
}

/** Only chats that were read: the AI's list must never point at one that does not exist. */
function hotChats(value: unknown, slice: ChatSlice) {
  const rows = Array.isArray(value) ? (value as unknown[]) : [];
  return rows.flatMap((raw) => {
    const row = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    const conversation = slice.conversations.get(text(row.conversation_id));
    return conversation ? [{ conversation_id: String(conversation._id), person: personOf(conversation), why: text(row.why).slice(0, 300) }] : [];
  });
}

function pub(doc: SocialChatSummaryDoc, names: Map<string, string>) {
  return {
    id: String(doc._id),
    platform: doc.platform ?? null,
    account_id: doc.account_id || null,
    conversation_id: doc.conversation_id || null,
    period: doc.period,
    from: doc.from.toISOString(),
    to: doc.to.toISOString(),
    conversations: doc.conversations,
    messages: doc.messages,
    overview: doc.overview,
    highlights: doc.highlights,
    questions: doc.questions,
    complaints: doc.complaints,
    hot_chats: doc.hot_chats.map(({ conversation_id, person, why }) => ({ conversation_id, person, why })),
    follow_ups: doc.follow_ups,
    tomorrow_plan: doc.tomorrow_plan,
    created_by_name: names.get(doc.created_by) ?? '',
    created_at: doc.created_at.toISOString(),
  };
}

const namesOf = (docs: readonly SocialChatSummaryDoc[]) => ownerNamesOf(docs.map((doc) => ({ owner_user_id: doc.created_by })));

export async function summarizeChats(input: ChatSummaryInput, user: { id: string }) {
  const period = periodOf(input);
  const slice = await chatSlice(input, period, MAX_MESSAGES);
  if (slice.messages.length === 0) throw new GraphQLError('There are no messages to review for these dates.', { extensions: { code: 'NOTHING_TO_REVIEW' } });
  const answer = await askForJson({
    task: 'marketing.chat_summary',
    systemKey: 'social.chat.summary',
    userKey: 'social.chat.summary.user',
    variables: {
      from: appDate(slice.messages[0].sent_at),
      to: appDate(slice.messages.at(-1)?.sent_at),
      network: input.platform ?? 'all networks',
      chats: transcript(slice),
    },
    detail: `${slice.messages.length} messages`,
    maxTokens: 2500,
  });
  const overview = text(answer.overview);
  if (!overview) throw new GraphQLError('The AI answered in a form that could not be read — try again.', { extensions: { code: 'AI_UNREADABLE' } });
  const doc = await SocialChatSummaryModel.create({
    platform: input.platform ?? null,
    account_id: input.account_id ?? '',
    conversation_id: input.conversation_id ?? '',
    period: input.period,
    ...period,
    conversations: new Set(slice.messages.map((message) => message.conversation_id)).size,
    messages: slice.messages.length,
    overview,
    highlights: stringList(answer.highlights, 10),
    questions: stringList(answer.questions, 10),
    complaints: stringList(answer.complaints, 10),
    hot_chats: hotChats(answer.hot_chats, slice),
    follow_ups: stringList(answer.follow_ups, 10),
    tomorrow_plan: stringList(answer.tomorrow_plan, 10),
    created_by: user.id,
  });
  const kept = doc.toObject();
  return pub(kept, await namesOf([kept]));
}

/** The reviews kept, newest first: one chat's when it names one, else a network's. */
export async function chatSummaries(filter: { platform?: SocialPlatform | null; conversation_id?: string | null; limit?: number | null }) {
  const docs = await SocialChatSummaryModel.find({
    ...(filter.platform ? { platform: filter.platform } : {}),
    ...(filter.conversation_id ? { conversation_id: filter.conversation_id } : {}),
  })
    .sort({ created_at: -1 })
    .limit(Math.min(MAX_LISTED, Math.max(1, filter.limit ?? DEFAULT_LISTED)))
    .lean<SocialChatSummaryDoc[]>();
  const names = await namesOf(docs);
  return docs.map((doc) => pub(doc, names));
}
