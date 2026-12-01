import type { SocialAccountHandle, SocialAppCredentials } from '../social.types';
import { conversationWith, recentConversations, sendPageMessage, type FetchedConversation, type OutgoingMessage } from './meta.messaging';
import { recentXConversations, sendXMessage, xConversationWith } from './x.messaging';

/**
 * Direct messages on whichever network the account is on: Meta's two through
 * the Page (meta.messaging.ts), X through the account itself (x.messaging.ts).
 * Everything that reads or sends a DM goes through here.
 */
export function sendChat(
  account: SocialAccountHandle,
  personId: string,
  message: OutgoingMessage,
  creds: SocialAppCredentials
): Promise<{ external_id: string; recipient_id: string }> {
  return account.platform === 'X' ? sendXMessage(account, personId, message) : sendPageMessage(account, { id: personId }, message, creds);
}

export const recentChats = (account: SocialAccountHandle, since: Date, creds: SocialAppCredentials): Promise<FetchedConversation[]> =>
  account.platform === 'X' ? recentXConversations(account, since) : recentConversations(account, since, creds);

export const chatWith = (account: SocialAccountHandle, personId: string, creds: SocialAppCredentials): Promise<FetchedConversation | null> =>
  account.platform === 'X' ? xConversationWith(account, personId) : conversationWith(account, personId, creds);
