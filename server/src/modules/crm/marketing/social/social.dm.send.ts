import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { userActor, withRun, type RunActor } from '../runs/marketingRun.service';
import { READERS } from './providers';
import { messagingPageOf } from './providers/meta.messaging';
import { sendChat } from './providers/messaging';
import { deleteXMessage } from './providers/x.messaging';
import { canDeleteMessage } from './social.chat.channels';
import { checkContent, partsOf, type ChatContent, type ChatPart } from './social.chat.content';
import { SocialConversationModel, SocialMessageModel, type SocialConversationDoc, type SocialMessageDoc } from './social.conversation.model';
import { socialCredentials } from './social.credentials';
import { recordDm } from './social.dm.ingest';
import { mapSendError } from './social.errors';
import { SocialAccountModel } from './social.model';
import { loadSocialSettings } from './social.settings';
import { freshHandle, type AccountWithTokens } from './social.sync';
import type { SocialAppCredentials } from './social.types';
import { isWindowed, missingDmPermission, sendTerms, windowOn, type SendTerms } from './social.window';

/**
 * A direct message from the Inbox (or an auto-reply rule), checked on the
 * server before anything goes: the conversation exists, the text fits, the
 * person has not opted out of automation, Meta's window allows it (social.window.ts
 * — never a cold DM), the account holds the messaging permission and is linked
 * to a Page, and no other send to this conversation is in flight. Every send
 * is a MarketingRun (Activity shows who sent what and what Meta said); the
 * message is kept in the thread whichever way it went, without a token. What
 * a send may carry, and the messages it becomes, is social.chat.content.ts.
 */
/** A send stuck longer than this (a crash mid-send) no longer blocks the next one. */
const LOCK_MS = 2 * 60_000;

export interface DmSender {
  user?: { id: string; email?: string | null };
  /** Set when an auto-reply rule sends: automation never uses the human-agent window and never writes to an opted-out person. */
  automation_rule_id?: string;
  /** What the automation is called in the thread; "Auto-reply" when it has no name of its own. */
  agent_name?: string;
  /** The approval run an approved auto-reply continues, so Activity shows the send under it. */
  parent_run_id?: string;
}

export function refuse(code: string, message: string, extensions: Record<string, unknown> = {}): never {
  throw new GraphQLError(message, { extensions: { code, ...extensions } });
}

/** Why a reply may not go, in the words the Inbox shows. */
export function windowClosedReason(automated: boolean, humanAgent: boolean): string {
  if (automated) return 'Automated replies only go within 24 hours of the person’s last message.';
  return humanAgent
    ? 'The messaging window is closed: replies go only within 7 days of the person’s last message, and never to someone who has not written.'
    : 'The messaging window is closed: replies go only within 24 hours of the person’s last message, and never to someone who has not written.';
}

interface Prepared {
  conversation: SocialConversationDoc;
  account: AccountWithTokens;
  terms: SendTerms;
  creds: SocialAppCredentials;
}

async function prepare(id: string, content: ChatContent, sender: DmSender): Promise<Prepared> {
  const conversation = isValidObjectId(id) ? await SocialConversationModel.findById(id).lean<SocialConversationDoc>() : null;
  if (!conversation) refuse('NOT_FOUND', 'Conversation not found');
  checkContent(content, conversation.platform);
  const automated = Boolean(sender.automation_rule_id);
  if (automated && conversation.opted_out) refuse('OPTED_OUT', 'This person opted out of automated messages.');
  const { human_agent_replies: humanAgent } = await loadSocialSettings();
  const terms = sendTerms(windowOn(conversation.platform, conversation.last_inbound_at, Date.now(), humanAgent), automated);
  if (!terms) refuse('WINDOW_CLOSED', windowClosedReason(automated, humanAgent));
  return { conversation, terms, ...(await messagingAccount(conversation.account_id)) };
}

/**
 * The account a message goes out from, with its app: refused when it needs
 * reconnecting, lacks the messaging permission, or (Instagram) is not linked
 * to a Facebook Page — the checks a DM and a private reply share.
 */
export async function messagingAccount(accountId: string): Promise<{ account: AccountWithTokens; creds: SocialAppCredentials }> {
  const account = isValidObjectId(accountId)
    ? await SocialAccountModel.findById(accountId).select('+access_token +refresh_token').lean<AccountWithTokens>()
    : null;
  if (!account) refuse('NOT_FOUND', 'Social account not found');
  if (account.status === 'EXPIRED') refuse('BAD_USER_INPUT', 'This account needs reconnecting in Social Accounts before it can send messages.');
  const missing = missingDmPermission(account);
  if (missing) refuse('NOT_CONFIGURED', `Sending messages needs the ${missing} permission. Reconnect the account to grant it.`);
  if (isWindowed(account.platform) && !messagingPageOf({ ...account, meta: (account.meta ?? {}) as Record<string, string> })) {
    refuse('NOT_CONFIGURED', 'Messaging needs this Instagram account to be linked to a Facebook Page. Link it in Meta, then reconnect.');
  }
  const creds = await socialCredentials(account.provider, account.env_entry_id);
  if (!creds) refuse('NOT_CONFIGURED', 'This network’s app is not set up yet — add it under Marketing › Settings › Integrations.');
  return { account, creds };
}

/** Meta's refusal in plain words; a dead token marks the account for reconnecting. */
export async function sendFailure(account: AccountWithTokens, error: unknown): Promise<string> {
  const mapped = mapSendError(error);
  if (mapped.reconnect) {
    await SocialAccountModel.updateOne({ _id: account._id }, { $set: { status: 'EXPIRED', last_error: mapped.message } });
  }
  return mapped.message;
}

async function lock(id: string): Promise<boolean> {
  const stale = new Date(Date.now() - LOCK_MS);
  const taken = await SocialConversationModel.updateOne(
    { _id: id, $or: [{ reply_lock_at: null }, { reply_lock_at: { $lt: stale } }] },
    { $set: { reply_lock_at: new Date() } }
  );
  return taken.modifiedCount > 0;
}

export async function actorOf(sender: Pick<DmSender, 'user' | 'agent_name'>): Promise<RunActor> {
  if (sender.user) return await userActor(sender.user);
  return { kind: 'AGENT', name: sender.agent_name ?? 'Auto-reply' };
}

const summaryOf = (message: ChatPart): string => (message.attachment ? `[${message.attachment.type}] ${message.attachment.url}` : message.text).slice(0, 200);

async function deliver(prepared: Prepared, message: ChatPart, actor: RunActor, parentRunId?: string) {
  const { conversation, account, terms, creds } = prepared;
  const who = conversation.participant.username || conversation.participant.name || 'a person';
  return withRun(
    {
      workflow: 'INBOX_REPLY',
      name: `Message to ${who} on ${account.platform}`,
      actor,
      links: { account_id: String(account._id) },
      ...(parentRunId ? { parent_run_id: parentRunId } : {}),
    },
    (run) =>
      run.step(
        'message',
        `Direct message · ${account.name || account.handle || String(account._id)}`,
        async () => {
          const handle = await freshHandle(account, READERS[account.platform], creds);
          const outgoing = { text: message.text, ...terms, ...(message.attachment ? { attachment: message.attachment } : {}) };
          return sendChat(handle, conversation.participant.external_id, outgoing, creds);
        },
        { tool: `${account.platform.toLowerCase()}.message`, input_summary: summaryOf(message), summarize: (result) => result.external_id }
      )
  );
}

/**
 * Send, or keep the failure and refuse with Meta's reason in plain words. Everything
 * that could refuse was checked in prepare(); what fails here is the network's
 * answer (or no answer). A dead token marks the account for reconnecting.
 */
async function deliverOrRefuse(prepared: Prepared, message: ChatPart, sender: DmSender, actor: RunActor, keepFailure: (message: string) => Promise<void>) {
  try {
    return await deliver(prepared, message, actor, sender.parent_run_id);
  } catch (error) {
    const reason = await sendFailure(prepared.account, error);
    await keepFailure(reason);
    return refuse('SEND_FAILED', `The message was not sent — ${reason}`);
  }
}

/** Send one message and keep it in the thread, sent or refused. */
async function sendPart(prepared: Prepared, message: ChatPart, sender: DmSender, actor: RunActor): Promise<void> {
  const conversationId = String(prepared.conversation._id);
  const base = {
    account_id: String(prepared.account._id),
    platform: prepared.conversation.platform,
    participant_id: prepared.conversation.participant.external_id,
    direction: 'OUT' as const,
    text: message.text,
    attachments: message.attachment ? [{ ...message.attachment, name: message.attachmentName }] : [],
    links: message.links,
    location: message.location,
    sent_by_user_id: actor.id ?? '',
    sent_by_name: actor.name ?? '',
    automation_rule_id: sender.automation_rule_id ?? '',
    tag: prepared.terms.tag,
  };
  const sent = await deliverOrRefuse(prepared, message, sender, actor, async (reason) => {
    await SocialMessageModel.create({ ...base, conversation_id: conversationId, external_id: '', sent_at: new Date(), status: 'FAILED', error: reason });
  });
  // Stored under the network's id, so the echo the webhook brings back is the same message.
  await recordDm({ ...base, external_id: sent.external_id, sent_at: new Date() });
}

/** Send words, a file or a place into a conversation; the first part the network refuses stops the rest. */
export async function sendChatMessage(id: string, content: ChatContent, sender: DmSender): Promise<void> {
  const prepared = await prepare(id, content, sender);
  if (!(await lock(id))) refuse('CONFLICT', 'A message to this person is already being sent.');
  try {
    const actor = await actorOf(sender);
    const parts = await partsOf(content, prepared.conversation, sender.user?.id ?? null);
    await inSequence(parts, (message) => sendPart(prepared, message, sender, actor));
    await SocialConversationModel.updateOne({ _id: id }, { $set: { status: 'REPLIED', unread_count: 0 } });
  } finally {
    await SocialConversationModel.updateOne({ _id: id }, { $set: { reply_lock_at: null } });
  }
}

export const sendDirectMessage = (id: string, text: string, sender: DmSender): Promise<void> => sendChatMessage(id, { text }, sender);

/**
 * Delete a message of ours on a network whose API allows it (X removes the
 * account's copy; the person keeps theirs). The row stays, marked with who
 * deleted it. Resolves to the conversation it was in.
 */
export async function deleteSentMessage(messageId: string, user: { id: string }): Promise<string> {
  const message = isValidObjectId(messageId) ? await SocialMessageModel.findById(messageId).lean<SocialMessageDoc>() : null;
  const conversation = message ? await SocialConversationModel.findById(message.conversation_id).lean<SocialConversationDoc>() : null;
  if (!message || !conversation) refuse('NOT_FOUND', 'Message not found');
  if (!canDeleteMessage(conversation.platform, message)) refuse('NOT_SUPPORTED', `${conversation.platform} does not let this message be deleted from here.`);
  const { account, creds } = await messagingAccount(conversation.account_id);
  try {
    await deleteXMessage(await freshHandle(account, READERS[account.platform], creds), message.external_id);
  } catch (error) {
    refuse('DELETE_FAILED', `The message was not deleted — ${await sendFailure(account, error)}`);
  }
  await SocialMessageModel.updateOne({ _id: messageId }, { $set: { deleted_at: new Date(), deleted_by: user.id } });
  logs.server.info('social-inbox', 'deleteMessage', { message_id: messageId, conversation_id: message.conversation_id, by: user.id });
  return message.conversation_id;
}
