import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { userActor, withRun } from '../runs/marketingRun.service';
import { DRAFT_READS, draftAnswer, type Draft, type DraftPurpose } from './social.aiReply.draft';
import { refuseIncoming } from './social.aiReply.guard';
import { AI_NAME } from './social.aiReply.queue';
import { answeredChats } from './social.aiReply.scope';
import { loadDmAutomation, withinSchedule, type DmAutomation } from './social.automation.settings';
import { dispatchReply } from './social.autoReply';
import { CAPPED_STATUSES, SocialAutoReplyModel } from './social.autoReply.model';
import { SocialConversationModel, SocialMessageModel, type SocialConversationDoc, type SocialMessageDoc } from './social.conversation.model';
import { readReplyOptions } from './social.reply.options';
import type { SocialAiPause } from './social.types';
import { windowOn } from './social.window';

/**
 * The AI that answers a chat by itself, where a marketer switched it on. It
 * runs only for a person's own message (or their silence after one), never to
 * start a chat. A message makes an answer due after a short wait
 * (social.aiReply.queue.ts), so several in a row get one answer; the scheduler
 * claims what is due, so two processes never answer the same one and a restart
 * loses nothing.
 *
 * Before anything is written: the master switch, the hours, Meta's window, the
 * person's opt-out, and how often it has answered this chat and account. Then
 * the guard reads what they wrote, the draft is made from public facts only,
 * the guard reads the draft, and the chat is checked again for anything newer.
 * It goes out through the same send path as a person's reply, which checks all
 * of it once more. Whenever it must not answer, the chat is paused for a
 * person and shown as flagged.
 */
const COMPONENT = 'social-ai-reply';
/** What an answer of the AI's is kept under: the message's automation, and the reply's rule. */
export const AI_REPLY_RULE = 'AI_CHAT';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
/** Two machines answering each other: this many answers in this time is nobody's conversation. */
const BURST = { answers: 6, ms: 5 * MINUTE_MS };
const BATCH = 10;
const MAX_ATTEMPTS = 3;
const RETRY_MS = 30_000;
/** A follow-up keeps an hour clear of the end of Meta's 24. */
const FOLLOW_UP_WINDOW_MS = 23 * HOUR_MS;

type Said = Pick<SocialMessageDoc, '_id' | 'direction' | 'text'>;

/** Stop answering this chat until a person looks: it opens again, counts as unread and shows as flagged. */
async function pause(conversation: SocialConversationDoc, reason: SocialAiPause): Promise<void> {
  await SocialConversationModel.updateOne(
    { _id: conversation._id },
    { $set: { 'ai_reply.paused_at': new Date(), 'ai_reply.pause_reason': reason, 'ai_reply.due_at': null, status: 'OPEN' }, $max: { unread_count: 1 } }
  );
  logs.server.info(COMPONENT, 'paused', { conversation_id: String(conversation._id), reason });
}

/** The chat's latest messages, oldest first. */
async function latestOf(conversationId: string): Promise<Said[]> {
  // One the network refused never reached the person, so it answered nothing.
  const messages = await SocialMessageModel.find({ conversation_id: conversationId, deleted_at: null, status: { $ne: 'FAILED' } })
    .sort({ sent_at: -1, _id: -1 })
    .limit(DRAFT_READS)
    .select('direction text')
    .lean<Said[]>();
  return [...messages].reverse();
}

/** What the person wrote since anyone last answered; empty when somebody has. */
function unanswered(messages: readonly Said[]): Said[] {
  const lastOurs = messages.map((one) => one.direction).lastIndexOf('OUT');
  return messages.slice(lastOurs + 1);
}

const lastId = (messages: readonly Said[]): string => String(messages.at(-1)?._id ?? '');

async function overLimit(conversation: SocialConversationDoc, settings: DmAutomation): Promise<boolean> {
  const count = (filter: Record<string, unknown>, ms: number) =>
    SocialAutoReplyModel.countDocuments({ kind: 'AI_CHAT', status: { $in: CAPPED_STATUSES }, created_at: { $gte: new Date(Date.now() - ms) }, ...filter });
  const chat = { conversation_id: String(conversation._id) };
  const [burst, inChat, onAccount] = await Promise.all([count(chat, BURST.ms), count(chat, DAY_MS), count({ account_id: conversation.account_id }, DAY_MS)]);
  return burst >= BURST.answers || inChat >= settings.ai_reply_chat_cap || onAccount >= settings.ai_reply_account_cap;
}

/** Whether the AI still may, and still needs to, send what it wrote: nothing newer was said and nobody switched it off meanwhile. */
async function stillCurrent(conversation: SocialConversationDoc, seen: string): Promise<boolean> {
  const id = String(conversation._id);
  const on = await SocialConversationModel.exists({ _id: id, ...answeredChats(await loadDmAutomation()), 'ai_reply.paused_at': null, opted_out: { $ne: true }, status: { $ne: 'SPAM' } });
  return on !== null && lastId(await latestOf(id)) === seen;
}

/** The AI says once, in its first answer, that it is one. */
async function withDisclosure(conversation: SocialConversationDoc, text: string, disclosure: string): Promise<string> {
  if (!disclosure) return text;
  const said = await SocialMessageModel.exists({ conversation_id: String(conversation._id), automation_rule_id: AI_REPLY_RULE, status: 'SENT' });
  return said ? text : `${disclosure}\n\n${text}`;
}

/** Keep and send an answer, or leave it in Approvals. One answer a message: false when it already has one. */
async function send(conversation: SocialConversationDoc, text: string, trigger: string, settings: DmAutomation): Promise<boolean> {
  return dispatchReply(
    {
      account_id: conversation.account_id,
      external_id: trigger,
      conversation_id: String(conversation._id),
      rule_id: AI_REPLY_RULE,
      rule_name: AI_NAME,
      kind: 'AI_CHAT',
      text: await withDisclosure(conversation, text, settings.ai_reply_disclosure),
    },
    settings.ai_reply_approval
  );
}

/** Give the chat to a person, telling the one who wrote unless they were trying to steer the AI. */
async function handOver(conversation: SocialConversationDoc, reason: SocialAiPause, trigger: string, settings: DmAutomation): Promise<void> {
  if (reason !== 'INJECTION' && settings.ai_reply_handoff_message) await send(conversation, settings.ai_reply_handoff_message, trigger, { ...settings, ai_reply_approval: false });
  await pause(conversation, reason);
}

function drafted(conversation: SocialConversationDoc, messages: readonly Said[], purpose: DraftPurpose, settings: DmAutomation): Promise<Draft> {
  const who = conversation.participant.username || conversation.participant.name || 'a person';
  return withRun(
    {
      workflow: 'INBOX_REPLY',
      name: `AI answer to ${who} on ${conversation.platform}`,
      trigger: 'WEBHOOK',
      actor: { kind: 'AGENT', name: AI_NAME },
      links: { account_id: conversation.account_id },
    },
    (run) =>
      run.step('draft', 'Write and check an answer', () => draftAnswer({ conversation, messages, purpose, settings, run }), {
        tool: 'ai.chat_auto_reply',
        input_summary: purpose,
        summarize: ({ action, reason, fault, reply }) => (action === 'HANDOFF' ? `HANDOFF: ${reason}` : fault ?? reply),
      })
  );
}

async function answer(conversation: SocialConversationDoc, settings: DmAutomation): Promise<void> {
  // They sent STOP, or were marked spam, after it became due: the AI reads nothing of theirs.
  if (conversation.opted_out || conversation.status === 'SPAM') return;
  const messages = await latestOf(String(conversation._id));
  const asked = unanswered(messages).map((one) => one.text).filter((text) => text.trim() !== '');
  // Somebody answered, or they sent only a picture or a story mention: there are no words to answer.
  if (asked.length === 0) return;
  if (windowOn(conversation.platform, conversation.last_inbound_at).state !== 'OPEN') return;
  if (await overLimit(conversation, settings)) return pause(conversation, 'LIMIT');
  const trigger = conversation.ai_reply.trigger_id;
  const refusal = asked.map((text) => refuseIncoming(text, settings.ai_reply_handoff_keywords)).find((found) => found !== null);
  if (refusal) return handOver(conversation, refusal, trigger, settings);
  const draft = await drafted(conversation, messages, 'ANSWER', settings);
  if (!(await stillCurrent(conversation, lastId(messages)))) return;
  if (draft.action === 'HANDOFF') return handOver(conversation, draft.reason, trigger, settings);
  if (draft.fault) {
    logs.server.warn(COMPONENT, 'unsafe', { conversation_id: String(conversation._id), fault: draft.fault, msg: 'the AI wrote something it may not send' });
    return handOver(conversation, 'UNSAFE_REPLY', trigger, settings);
  }
  await send(conversation, draft.reply, trigger, settings);
}

/** The AI or the network failed: try again a little later, and after a few times give the chat to a person. */
async function retryLater(conversation: SocialConversationDoc, error: unknown): Promise<void> {
  logs.server.warn(COMPONENT, 'answer', { error, conversation_id: String(conversation._id), attempts: conversation.ai_reply.attempts });
  // A refused send is an answered event: asking again would only be refused again.
  const refused = error instanceof GraphQLError;
  if (refused || conversation.ai_reply.attempts >= MAX_ATTEMPTS) return pause(conversation, 'FAILED');
  await SocialConversationModel.updateOne(
    { _id: conversation._id, 'ai_reply.due_at': null, 'ai_reply.paused_at': null },
    { $set: { 'ai_reply.due_at': new Date(Date.now() + RETRY_MS * conversation.ai_reply.attempts) } }
  );
}

async function answerDue(id: unknown, settings: DmAutomation, now: Date): Promise<boolean> {
  const conversation = await SocialConversationModel.findOneAndUpdate(
    { _id: id, ...answeredChats(settings), 'ai_reply.paused_at': null, 'ai_reply.due_at': { $lte: now } },
    { $set: { 'ai_reply.due_at': null }, $inc: { 'ai_reply.attempts': 1 } },
    { returnDocument: 'after' }
  ).lean<SocialConversationDoc>();
  if (!conversation) return false;
  await answer(conversation, settings).catch((error: unknown) => retryLater(conversation, error));
  return true;
}

/** Answer every chat whose answer is due. Outside the team's hours they wait, and are answered when the hours open if Meta's window still is. */
export async function runDueReplies(now = new Date()): Promise<number> {
  const settings = await loadDmAutomation();
  if (!settings.ai_reply_enabled || !withinSchedule(settings, now)) return 0;
  const due = await SocialConversationModel.find({ ...answeredChats(settings), 'ai_reply.paused_at': null, 'ai_reply.due_at': { $ne: null, $lte: now } })
    .sort({ 'ai_reply.due_at': 1 })
    .limit(BATCH)
    .select('_id')
    .lean();
  const answered = await Promise.all(due.map(({ _id }) => answerDue(_id, settings, now)));
  return answered.filter(Boolean).length;
}

/** One follow-up, at most, after each message of theirs. One that cannot be written well is simply not sent. */
async function followUp(conversation: SocialConversationDoc, settings: DmAutomation): Promise<boolean> {
  const claimed = await SocialConversationModel.updateOne(
    { _id: conversation._id, 'ai_reply.followed_up_for': { $ne: conversation.last_inbound_at } },
    { $set: { 'ai_reply.followed_up_for': conversation.last_inbound_at } }
  );
  if (claimed.modifiedCount === 0 || (await overLimit(conversation, settings))) return false;
  const messages = await latestOf(String(conversation._id));
  if (messages.at(-1)?.direction !== 'OUT') return false;
  const draft = await drafted(conversation, messages, 'FOLLOW_UP', settings);
  if (draft.action === 'HANDOFF' || draft.fault || !(await stillCurrent(conversation, lastId(messages)))) return false;
  return send(conversation, draft.reply, `follow-up:${lastId(messages)}`, settings);
}

/** The chats that went quiet after our answer, while Meta still lets a reply go. */
export async function runFollowUps(now = new Date()): Promise<number> {
  const settings = await loadDmAutomation();
  if (!settings.ai_reply_enabled || !settings.follow_up_enabled || !withinSchedule(settings, now)) return 0;
  const quiet = await SocialConversationModel.find({
    ...answeredChats(settings),
    'ai_reply.paused_at': null,
    opted_out: { $ne: true },
    status: 'REPLIED',
    last_inbound_at: { $gte: new Date(now.getTime() - FOLLOW_UP_WINDOW_MS) },
    last_message_at: { $lte: new Date(now.getTime() - settings.follow_up_hours * HOUR_MS) },
    $expr: { $ne: ['$ai_reply.followed_up_for', '$last_inbound_at'] },
  })
    .sort({ last_message_at: 1 })
    .limit(BATCH)
    .lean<SocialConversationDoc[]>();
  const sent = await Promise.all(
    quiet.map((conversation) =>
      followUp(conversation, settings).catch((error: unknown) => {
        logs.server.warn(COMPONENT, 'followUp', { error, conversation_id: String(conversation._id) });
        return false;
      })
    )
  );
  return sent.filter(Boolean).length;
}

/**
 * Switch the AI on or off in one chat. On also takes it off pause, and keeps
 * what it is to answer by when that is given; off keeps it for the next time.
 */
export async function setAiReply(id: string, enabled: boolean, user: { id: string; email?: string | null }, input?: unknown): Promise<void> {
  const options = enabled && input ? readReplyOptions(input) : null;
  if (enabled && !(await loadDmAutomation()).ai_reply_enabled) {
    throw new GraphQLError('AI auto-reply is switched off for every chat in Direct Messages › Automation.', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const actor = await userActor(user);
  const updated = isValidObjectId(id)
    ? await SocialConversationModel.updateOne(
        { _id: id },
        {
          $set: {
            'ai_reply.enabled': enabled,
            'ai_reply.by_user_id': user.id,
            'ai_reply.by_name': actor.name || actor.email || '',
            'ai_reply.at': new Date(),
            'ai_reply.paused_at': null,
            'ai_reply.pause_reason': null,
            // An answer on its way is kept when only what it goes by is changed.
            ...(enabled ? {} : { 'ai_reply.due_at': null }),
            ...(options ? { 'ai_reply.options': options } : {}),
          },
        }
      )
    : null;
  if (!updated || updated.matchedCount === 0) throw new GraphQLError('Conversation not found', { extensions: { code: 'NOT_FOUND' } });
  logs.server.info(COMPONENT, 'switch', { conversation_id: id, enabled, basis: options?.basis, language: options?.language, by: user.id });
}

/** How many answers the AI gave (or left for approval) in this chat in the last 24 hours. */
export const aiRepliesToday = (conversationId: string): Promise<number> =>
  SocialAutoReplyModel.countDocuments({
    conversation_id: conversationId,
    kind: 'AI_CHAT',
    status: { $in: CAPPED_STATUSES },
    created_at: { $gte: new Date(Date.now() - DAY_MS) },
  }).exec();
