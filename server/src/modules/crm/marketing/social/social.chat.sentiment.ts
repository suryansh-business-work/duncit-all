import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { loadDmAutomation } from './social.automation.settings';
import { transcriptOf } from './social.chat.score';
import { SocialConversationModel, type SocialConversationDoc } from './social.conversation.model';
import { askForJson, stringList, text } from './social.llm';
import {
  SOCIAL_CHAT_EMOTIONS,
  SOCIAL_CHAT_MOODS,
  SOCIAL_CHAT_TRENDS,
  SOCIAL_SEVERITIES,
  type SocialChatEmotion,
  type SocialChatMood,
  type SocialChatTrend,
  type SocialSeverity,
} from './social.types';

/**
 * How the person in a chat feels, read by the AI: a score from 0 (very
 * unhappy) through 50 (neutral) to 100 (very happy), the mood, which way it is
 * going, how soon somebody should look, the emotions behind it, why, and what
 * to do. Read after each new message of theirs while Automation says so, and
 * whenever a marketer presses Analyse. The scores before are kept, so a chat
 * shows how the feeling moved. Both turns come from the AI Library.
 */
const BATCH = 5;
const MAX_PER_PASS = 30;
const TOP_SCORE = 100;
const MAX_EMOTIONS = 3;
const MAX_ADVICE = 3;
const LINE = 200;
const HISTORY = 20;

interface Feeling {
  score: number;
  mood: SocialChatMood;
  trend: SocialChatTrend;
  urgency: SocialSeverity;
  emotions: SocialChatEmotion[];
  reason: string;
  advice: string[];
}

const oneOf = <T extends string>(allowed: readonly T[], value: unknown): T | null => allowed.find((one) => one === value) ?? null;

/** One chat's answer, or null when it carries no readable score or mood. */
function feelingOf(raw: Record<string, unknown>): Feeling | null {
  const score = Number(raw.score);
  const mood = oneOf(SOCIAL_CHAT_MOODS, raw.mood);
  if (!mood || raw.score === null || !Number.isFinite(score)) return null;
  return {
    score: Math.min(TOP_SCORE, Math.max(0, Math.round(score))),
    mood,
    trend: oneOf(SOCIAL_CHAT_TRENDS, raw.trend) ?? 'STEADY',
    urgency: oneOf(SOCIAL_SEVERITIES, raw.urgency) ?? 'LOW',
    emotions: stringList(raw.emotions, MAX_EMOTIONS).flatMap((emotion) => oneOf(SOCIAL_CHAT_EMOTIONS, emotion) ?? []),
    reason: text(raw.reason).slice(0, LINE),
    advice: stringList(raw.advice, MAX_ADVICE).map((line) => line.slice(0, LINE)),
  };
}

async function feelings(batch: readonly SocialConversationDoc[]): Promise<Map<string, Feeling>> {
  const chats = await Promise.all(
    batch.map(async (conversation) => JSON.stringify({ id: String(conversation._id), network: conversation.platform, chat: await transcriptOf(conversation) }))
  );
  const answer = await askForJson({
    task: 'marketing.chat_sentiment',
    systemKey: 'social.chat.sentiment',
    userKey: 'social.chat.sentiment.user',
    variables: { chats: chats.join('\n') },
    detail: `${batch.length} chats`,
    maxTokens: 1500,
  });
  const results = Array.isArray(answer.results) ? (answer.results as unknown[]) : [];
  const read = results.flatMap((raw): [string, Feeling][] => {
    const row = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    const feeling = feelingOf(row);
    return feeling ? [[text(row.id), feeling]] : [];
  });
  return new Map(read);
}

/** Written only while the chat is as it was read: a message that came meanwhile is read by the next pass. */
async function save(conversation: SocialConversationDoc, feeling: Feeling): Promise<void> {
  const at = new Date();
  const history = [...(conversation.sentiment?.history ?? []), { score: feeling.score, at }].slice(-HISTORY);
  await SocialConversationModel.updateOne({ _id: conversation._id, last_inbound_at: conversation.last_inbound_at }, { $set: { sentiment: { ...feeling, read_at: at, history } } });
}

async function readBatch(batch: readonly SocialConversationDoc[]): Promise<number> {
  const read = await feelings(batch);
  const done = batch.flatMap((conversation) => {
    const feeling = read.get(String(conversation._id));
    return feeling ? [{ conversation, feeling }] : [];
  });
  await Promise.all(done.map(({ conversation, feeling }) => save(conversation, feeling)));
  return done.length;
}

/**
 * Read the chats with something new from the person since the last read (or
 * never read), latest first; nothing when Automation turned it off. An AI that
 * cannot answer stops the pass and leaves the rest for the next one.
 */
export async function readPendingSentiment(): Promise<number> {
  if (!(await loadDmAutomation()).auto_sentiment) return 0;
  const waiting = await SocialConversationModel.find({
    status: { $ne: 'SPAM' },
    last_inbound_at: { $ne: null },
    $or: [{ sentiment: null }, { $expr: { $gt: ['$last_inbound_at', '$sentiment.read_at'] } }],
  })
    .sort({ last_message_at: -1 })
    .limit(MAX_PER_PASS)
    .lean<SocialConversationDoc[]>();
  const batches = Array.from({ length: Math.ceil(waiting.length / BATCH) }, (_, at) => waiting.slice(at * BATCH, (at + 1) * BATCH));
  let read = 0;
  try {
    await inSequence(batches, async (batch) => {
      read += await readBatch(batch);
    });
  } catch (error) {
    logs.server.warn('social-inbox', 'readSentiment', { error, read, waiting: waiting.length, msg: 'the AI did not answer; the chats left wait for the next pass' });
  }
  return read;
}

/** "Analyse" on one chat. Unlike the pass, a failure here is told to the person who asked. */
export async function analyseSentiment(id: string): Promise<void> {
  const conversation = isValidObjectId(id) ? await SocialConversationModel.findById(id).lean<SocialConversationDoc>() : null;
  if (!conversation) throw new GraphQLError('Conversation not found', { extensions: { code: 'NOT_FOUND' } });
  if ((await readBatch([conversation])) === 0) throw new GraphQLError('The AI could not read this chat — try again.', { extensions: { code: 'AI_UNREADABLE' } });
}
