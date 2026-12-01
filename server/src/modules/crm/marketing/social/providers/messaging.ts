import type { SocialAccountHandle, SocialAppCredentials } from '../social.types';
import {
  conversationWith,
  participantProfile,
  recentConversations,
  sendPageMessage,
  type FetchedConversation,
  type OutgoingMessage,
  type ParticipantProfile,
} from './meta.messaging';
import { recentXConversations, sendXMessage, xConversationWith, xPerson } from './x.messaging';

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

/** The name, username and picture the network gives for a person who wrote to us. */
export const chatPerson = (account: SocialAccountHandle, personId: string, creds: SocialAppCredentials): Promise<ParticipantProfile> =>
  account.platform === 'X' ? xPerson(account, personId) : participantProfile(account, personId, creds);
