import type { MockedResponse } from '@apollo/client/testing';
import { SOCIAL_CHAT_NAV, type SocialChatAccount, type SocialChatChannel, type SocialChatLinkInsight, type SocialChatNavChannel, type SocialChatSummary } from '../../src/pages/direct-messages/queries';

export const chatNavMock = (channels: SocialChatNavChannel[]): MockedResponse => ({
  request: { query: SOCIAL_CHAT_NAV },
  result: { data: { socialChatChannels: channels.map((channel) => ({ __typename: 'SocialChatChannel', ...channel })) } },
});

export const makeChatAccount = (over: Partial<SocialChatAccount> = {}): SocialChatAccount => ({
  id: 'sa1',
  name: 'Duncit IG',
  handle: 'duncit._',
  avatar_url: 'https://cdn/duncit.jpg',
  status: 'CONNECTED',
  missing_permission: null,
  ready: true,
  ...over,
});

export const makeChannel = (over: Partial<SocialChatChannel> = {}): SocialChatChannel => ({
  platform: 'INSTAGRAM',
  supported: true,
  enabled: true,
  accounts: [makeChatAccount()],
  unread: 2,
  open: 5,
  max_length: 1000,
  attachments: [
    { kind: 'IMAGE', extensions: ['png', 'jpg'], max_bytes: 8 * 1024 * 1024 },
    { kind: 'AUDIO', extensions: ['mp3', 'mp4'], max_bytes: 25 * 1024 * 1024 },
    { kind: 'FILE', extensions: ['pdf'], max_bytes: 25 * 1024 * 1024 },
  ],
  can_delete: false,
  can_edit: false,
  windowed: true,
  ...over,
});

/** A network the API gives no messages on. */
export const makeUnsupported = (over: Partial<SocialChatChannel> = {}): SocialChatChannel =>
  makeChannel({ platform: 'THREADS', supported: false, enabled: false, accounts: [], unread: 0, open: 0, max_length: 0, attachments: [], windowed: false, ...over });

export const makeChatSummary = (over: Partial<SocialChatSummary> = {}): SocialChatSummary => ({
  id: 'sum1',
  platform: 'INSTAGRAM',
  conversation_id: null,
  period: 'TODAY',
  from: '2026-11-30T00:00:00.000Z',
  to: '2026-12-01T00:00:00.000Z',
  conversations: 2,
  messages: 9,
  overview: 'People asked about Sunday.',
  highlights: ['Two want to host'],
  questions: ['Is it open to beginners?'],
  complaints: ['Late reply'],
  hot_chats: [{ conversation_id: 'dm1', person: 'Asha K', why: 'Wants to host' }],
  follow_ups: ['Call Asha'],
  tomorrow_plan: ['Post the slots'],
  created_by_name: 'Dee Em',
  created_at: '2026-11-30T10:00:00.000Z',
  ...over,
});

export const makeInsight = (over: Partial<SocialChatLinkInsight> = {}): SocialChatLinkInsight => ({
  link: { id: 'sl1', url: 'https://duncit.com/pods/1', short_url: 'https://duncit.com/Ab1cd2EF', clicks: 4, last_clicked_at: '2026-11-30T10:00:00.000Z' },
  stats: { total_clicks: 4, unique_visitors: 3, countries: [{ label: 'India', count: 4 }], devices: [{ label: 'Mobile', count: 4 }], platforms: [] },
  ...over,
});
