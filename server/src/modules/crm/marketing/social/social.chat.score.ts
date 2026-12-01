import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { askForJson, text } from './social.llm';
import { SocialConversationModel, SocialMessageModel, type SocialConversationDoc } from './social.conversation.model';
import { loadSocialSettings } from './social.settings';
import {
  SOCIAL_CHAT_LABELS,
  SOCIAL_SENTIMENTS,
  SOCIAL_SEVERITIES,
  type SocialAiStatus,
  type SocialChatLabel,
  type SocialSentiment,
  type SocialSeverity,
} from './social.types';

/**
 * The AI's read of a chat: a score from 0 to 100 for how much it is worth
 * acting on, what it is (a hot lead, interest, support, a complaint, general
 * talk, spam), why, and whether a person must look at it. A chat waits
 * (`ai_status` PENDING) after each new message from the person and is read by
 * the next pass; an AI that is off or unreachable leaves it waiting. Both
 * turns come from the AI Library (social.chat.score).
 */
const BATCH = 5;
const MAX_PER_PASS = 50;
const MESSAGES_READ = 30;
const CHARS_READ = 3000;
const TOP_SCORE = 100;

interface Verdict {
  score: number;
  label: SocialChatLabel;
  reason: string;
  sentiment: SocialSentiment;
  flagged: boolean;
  severity: SocialSeverity | null;
}

const oneOf = <T extends string>(allowed: readonly T[], value: unknown): T | null => allowed.find((one) => one === value) ?? null;

/** One chat's answer, or null when it carries no readable score or label. */
function verdictOf(raw: Record<string, unknown>): Verdict | null {
  const score = Number(raw.score);
  const label = oneOf(SOCIAL_CHAT_LABELS, raw.label);
  if (!label || raw.score === null || !Number.isFinite(score)) return null;
  const flagged = raw.flagged === true;
  return {
    score: Math.min(TOP_SCORE, Math.max(0, Math.round(score))),
    label,
    reason: text(raw.reason).slice(0, 300),
    sentiment: oneOf(SOCIAL_SENTIMENTS, raw.sentiment) ?? 'NEUTRAL',
    flagged,
    severity: flagged ? oneOf(SOCIAL_SEVERITIES, raw.severity) : null,
  };
}

/** The chat's latest messages as the AI reads them, oldest first. */
export async function transcriptOf(conversation: SocialConversationDoc): Promise<string> {
  const latest = await SocialMessageModel.find({ conversation_id: String(conversation._id), deleted_at: null })
    .sort({ sent_at: -1 })
    .limit(MESSAGES_READ)
    .select('direction text attachments')
    .lean();
  const lines = [...latest].reverse().map((message) => {
    const files = message.attachments.map((file) => `[${file.type}]`).join(' ');
    return `${message.direction === 'IN' ? 'Person' : 'Us'}: ${[message.text, files].filter(Boolean).join(' ')}`;
  });
  return lines.join('\n').slice(-CHARS_READ);
}

async function verdicts(batch: readonly SocialConversationDoc[]): Promise<Map<string, Verdict>> {
  const chats = await Promise.all(
    batch.map(async (conversation) => JSON.stringify({ id: String(conversation._id), network: conversation.platform, chat: await transcriptOf(conversation) }))
  );
  const answer = await askForJson({
    task: 'marketing.chat_score',
    systemKey: 'social.chat.score',
    userKey: 'social.chat.score.user',
    variables: { chats: chats.join('\n') },
    detail: `${batch.length} chats`,
    maxTokens: 1500,
  });
  const results = Array.isArray(answer.results) ? (answer.results as unknown[]) : [];
  const read = results.flatMap((raw): [string, Verdict][] => {
    const row = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    const verdict = verdictOf(row);
    return verdict ? [[text(row.id), verdict]] : [];
  });
  return new Map(read);
}

/** Written only while the chat is as it was read: a message that came meanwhile is scored by the next pass. */
async function save(conversation: SocialConversationDoc, verdict: Verdict): Promise<void> {
  const status: SocialAiStatus = verdict.flagged ? 'FLAGGED' : 'CLEAN';
  await SocialConversationModel.updateOne(
    { _id: conversation._id, last_inbound_at: conversation.last_inbound_at },
    {
      $set: {
        ai_status: status,
        ai_sentiment: verdict.sentiment,
        ai_severity: verdict.severity,
        ai_reason: verdict.flagged ? verdict.reason : '',
        chat_score: verdict.score,
        chat_label: verdict.label,
        chat_score_reason: verdict.reason,
        chat_scored_at: new Date(),
      },
    }
  );
}

async function scoreBatch(batch: readonly SocialConversationDoc[]): Promise<number> {
  const read = await verdicts(batch);
  const scored = batch.filter((conversation) => read.has(String(conversation._id)));
  await Promise.all(scored.map((conversation) => save(conversation, read.get(String(conversation._id)) as Verdict)));
  return scored.length;
}

/**
 * Score the chats waiting to be read, latest first; nothing when Social
 * settings turned the AI's reading off. An AI that cannot answer stops the
 * pass and leaves the rest waiting for the next one.
 */
export async function scorePendingChats(): Promise<number> {
  if (!(await loadSocialSettings()).auto_triage) return 0;
  const waiting = await SocialConversationModel.find({ ai_status: 'PENDING', last_inbound_at: { $ne: null } })
    .sort({ last_message_at: -1 })
    .limit(MAX_PER_PASS)
    .lean<SocialConversationDoc[]>();
  const batches = Array.from({ length: Math.ceil(waiting.length / BATCH) }, (_, at) => waiting.slice(at * BATCH, (at + 1) * BATCH));
  let scored = 0;
  try {
    await inSequence(batches, async (batch) => {
      scored += await scoreBatch(batch);
    });
  } catch (error) {
    logs.server.warn('social-inbox', 'scoreChats', { error, scored, waiting: waiting.length, msg: 'the AI did not answer; the chats left wait for the next pass' });
  }
  return scored;
}

/** "Score again" on one chat. Unlike the pass, a failure here is told to the person who asked. */
export async function scoreChat(id: string): Promise<void> {
  const conversation = isValidObjectId(id) ? await SocialConversationModel.findById(id).lean<SocialConversationDoc>() : null;
  if (!conversation) throw new GraphQLError('Conversation not found', { extensions: { code: 'NOT_FOUND' } });
  const scored = await scoreBatch([conversation]);
  if (scored === 0) throw new GraphQLError('The AI could not score this chat — try again.', { extensions: { code: 'AI_UNREADABLE' } });
}
