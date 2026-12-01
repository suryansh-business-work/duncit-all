import type { MockedResponse } from '@apollo/client/testing';
import { vi } from 'vitest';
import type { useConversationActions } from '../../src/pages/inbox-page/dms/useConversationActions';
import { makeShortLinkClickRow } from './short-links.mock';
import { SOCIAL_CHAT_NAV, type SocialChatAccount, type SocialChatChannel, type SocialChatLeadOption, type SocialChatLinkClick, type SocialChatLinkInsight, type SocialChatNavChannel, type SocialChatSummary } from '../../src/pages/direct-messages/queries';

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

/** A lead offered for a chat: one found by searching, until it says what it matched on. */
export const makeLeadOption = (over: Partial<SocialChatLeadOption> = {}): SocialChatLeadOption => ({
  type: 'VENUE_LEAD',
  lead_id: 'v1',
  name: 'Grand Hall',
  detail: 'Pune',
  matched_on: [],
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

export const makeChatClick = (over: Partial<SocialChatLinkClick> = {}): SocialChatLinkClick => ({
  ...makeShortLinkClickRow(),
  visitor_name: null,
  visitor_no: 1,
  visitor_clicks: 2,
  ...over,
});

export const makeInsight = (over: Partial<SocialChatLinkInsight> = {}): SocialChatLinkInsight => ({
  link: { id: 'sl1', url: 'https://duncit.com/pods/1', short_url: 'https://duncit.com/Ab1cd2EF', clicks: 4, last_clicked_at: '2026-11-30T10:00:00.000Z' },
  stats: { total_clicks: 4, unique_visitors: 3, countries: [{ label: 'India', count: 4 }], devices: [{ label: 'Mobile', count: 4 }], platforms: [] },
  ...over,
});

type ChatActions = ReturnType<typeof useConversationActions>;

/** What a chat's panes may do, each a spy that works; a test names the ones that are busy or refused. */
export const makeChatActions = (over: Partial<ChatActions> = {}): ChatActions => ({
  busy: false,
  scoring: false,
  suggesting: false,
  analysing: false,
  refreshing: false,
  switching: false,
  mapping: false,
  assign: vi.fn(async () => true),
  setStatus: vi.fn(async () => true),
  send: vi.fn(async () => true),
  remove: vi.fn(async () => true),
  score: vi.fn(async () => true),
  analyse: vi.fn(async () => true),
  refreshPerson: vi.fn(async () => true),
  setAutoReply: vi.fn(async () => true),
  map: vi.fn(async () => true),
  unmap: vi.fn(async () => true),
  createLead: vi.fn(async () => true),
  suggest: vi.fn(async () => null),
  ...over,
});
