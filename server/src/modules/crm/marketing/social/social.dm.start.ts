import { logs } from '@observability/log';
import { DIGITS, escapeRegExp } from '@utils/regex';
import { isSocialHandle } from '@utils/social-handle';
import { READERS } from './providers';
import { chatWith } from './providers/messaging';
import type { FetchedConversation } from './providers/meta.messaging';
import { SocialConversationModel } from './social.conversation.model';
import { checkDmText } from './social.chat.content';
import { messagingAccount, refuse, sendDirectMessage, sendFailure } from './social.dm.send';
import { storeConversation } from './social.dm.sync';
import { freshHandle, type AccountWithTokens } from './social.sync';
import type { SocialAppCredentials } from './social.types';

/**
 * "New message" in the Inbox: a direct message to a person named by their ID
 * (Instagram- or Page-scoped) or by the @username of someone already in the
 * Inbox. Meta lets an account message only a person who wrote to it first,
 * inside its messaging window, so this never opens a conversation: it finds
 * the one the person started — stored, or read from Meta on the spot and
 * stored through the sync's own door — and sends through sendDirectMessage,
 * which checks the window, the permission, the Page link and the send lock and
 * logs the run. With no conversation at all it refuses with NO_CONVERSATION.
 */
export interface NewDirectMessage {
  account_id: string;
  /** Digits alone are the person's scoped ID; `@name` (or any other handle) is a username. */
  recipient: string;
  text: string;
}

type Recipient = { id: string } | { username: string };

/** Who the message is for, or a refusal saying what to type instead. */
export function recipientOf(raw: string): Recipient {
  const value = raw.trim();
  const named = value.startsWith('@');
  const bare = named ? value.slice(1) : value;
  if (!isSocialHandle(bare)) {
    refuse('BAD_USER_INPUT', 'Enter the person’s Instagram or Facebook ID (digits only), or the @username of someone already in the Inbox.');
  }
  return !named && DIGITS.test(bare) ? { id: bare } : { username: bare };
}

/** The account's stored conversation with the person — by ID, or by username without regard to case — or null. */
async function storedConversation(accountId: string, recipient: Recipient): Promise<string | null> {
  const who =
    'id' in recipient
      ? { 'participant.external_id': recipient.id }
      : { 'participant.username': { $regex: `^${escapeRegExp(recipient.username)}$`, $options: 'i' } };
  const found = await SocialConversationModel.findOne({ account_id: accountId, ...who }).sort({ last_message_at: -1 }).select('_id').lean();
  return found ? String(found._id) : null;
}

/** Meta's conversation with the person, or null when there is none. A failed read is refused in plain words (a dead token marks the account). */
async function askMeta(account: AccountWithTokens, creds: SocialAppCredentials, id: string): Promise<FetchedConversation | null> {
  try {
    const handle = await freshHandle(account, READERS[account.platform], creds);
    return await chatWith(handle, id, creds);
  } catch (error) {
    const message = await sendFailure(account, error);
    logs.server.warn('social-inbox', 'startDirectMessage', { error, account_id: String(account._id), msg: 'reading the conversation from Meta failed' });
    return refuse('LOOKUP_FAILED', `Meta could not be asked for this conversation — ${message}`);
  }
}

/** A conversation only Meta knows about yet, stored the way the sync stores it; its id, or null when the person never wrote. */
async function fetchedConversation(account: AccountWithTokens, creds: SocialAppCredentials, id: string): Promise<string | null> {
  const conversation = await askMeta(account, creds, id);
  if (!conversation) return null;
  const accountId = String(account._id);
  await storeConversation(account, accountId, conversation);
  return storedConversation(accountId, { id });
}

/** Sends the message and resolves to the conversation it went into. Only a person sends one — never automation. */
export async function startDirectMessage(input: NewDirectMessage, sender: { user: { id: string; email?: string | null } }): Promise<string> {
  const recipient = recipientOf(input.recipient);
  const { account, creds } = await messagingAccount(input.account_id);
  checkDmText(input.text.trim(), account.platform);
  const accountId = String(account._id);
  const conversationId =
    (await storedConversation(accountId, recipient)) ?? ('id' in recipient ? await fetchedConversation(account, creds, recipient.id) : null);
  if (!conversationId) {
    const name = account.name || account.handle || 'This account';
    refuse('NO_CONVERSATION', `${name} can message only people who have written to it first. No conversation with this person was found.`);
  }
  await sendDirectMessage(conversationId, input.text, sender);
  logs.server.info('social-inbox', 'startDirectMessage', { account_id: accountId, conversation_id: conversationId, by: sender.user.id });
  return conversationId;
}
