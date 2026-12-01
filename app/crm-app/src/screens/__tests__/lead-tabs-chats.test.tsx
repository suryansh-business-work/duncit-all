import { act, fireEvent, screen } from '@testing-library/react-native';
import { print } from 'graphql';
import { Linking } from 'react-native';

import type { Lead } from '@/features/leads/useLead';
import { CrmAppSocialChatThreadDocument, CrmAppSocialChatsDocument } from '@/graphql/socialChats';
import { CrmAppUserLeadDocument } from '@/graphql/userLeads';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { ChatMessageBubble } from '../lead/tabs/chats/ChatMessageBubble';
import { ChatRow } from '../lead/tabs/chats/ChatRow';
import {
  mapHref,
  personOf,
  previewKindOf,
  type Chat,
  type ChatMessage,
} from '../lead/tabs/chats/chatTypes';
import { ChatsTab } from '../lead/tabs/ChatsTab';
import { UserLeadDetailScreen } from '../user-leads/UserLeadDetailScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
// The other panes of a WhatsApp lead have their own suites.
jest.mock('../user-leads/detail/OverviewTab', () => ({ OverviewTab: () => null }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() }),
  useRoute: () => ({ params: { id: 'u1' } }),
  useFocusEffect: jest.fn(),
}));

/** Lead › Chats and WhatsApp lead › Chats: the social messages matched to the person, read only. */

const request = gqlRequest as jest.Mock;

const chat = (over: Partial<Chat> = {}): Chat => ({
  conversation_id: 'c1',
  platform: 'INSTAGRAM',
  account_name: 'Duncit IG',
  participant: { external_id: 'igsid-1', username: 'asha.k', name: 'Asha K', avatar_url: '' },
  last_message_at: '2026-11-29T10:00:00.000Z',
  last_message_text: 'Is Sunday open?',
  chat_score: 82,
  chat_label: 'HOT_LEAD',
  chat_score_reason: 'Wants to host on Sunday.',
  matched_on: ['HANDLE', 'PHONE'],
  mapped: false,
  ...over,
});
const nameless = { external_id: 'x', username: '', name: '', avatar_url: '' };

const message = (over: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 'm1',
  direction: 'IN',
  text: 'Hello',
  attachments: [],
  location: null,
  links: [],
  sent_at: '2026-11-29T10:00:00.000Z',
  status: 'RECEIVED',
  error: '',
  sent_by_name: '',
  automated: false,
  deleted_at: null,
  ...over,
});

const lead: Lead = {
  id: 'v1',
  name: 'Grand Hall',
  city: 'Pune',
  lead_status: 'Won',
  priority: 'High',
  assigned_to: 'Priya',
  next_follow_up_date: null,
  contacts: [],
  activity_log: [],
};
const tab = () =>
  renderWithTheme(<ChatsTab kind="VENUE_LEAD" id="v1" lead={lead} onChanged={jest.fn()} />);

type Answer = () => unknown;
let answers: Map<unknown, Answer>;
const varsOf = (doc: unknown) => request.mock.calls.find(([asked]) => asked === doc)?.[1];
const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  answers = new Map<unknown, Answer>([
    [CrmAppSocialChatsDocument, () => ({ socialChatHistory: [chat()] })],
    [
      CrmAppSocialChatThreadDocument,
      () => ({
        socialChatHistoryThread: [
          message(),
          message({ id: 'm2', direction: 'OUT', text: 'Yes, 8 spots', sent_by_name: 'Dee' }),
        ],
      }),
    ],
  ]);
  request.mockImplementation(async (doc: unknown) => answers.get(doc)?.());
});

describe('ChatsTab', () => {
  it('lists the lead’s chats, opens one, and goes back to them all', async () => {
    tab();
    const row = await screen.findByTestId('social-chat-c1');
    expect(varsOf(CrmAppSocialChatsDocument)).toEqual({ subject: 'VENUE_LEAD', id: 'v1' });
    for (const text of [
      /Asha K/,
      /Instagram · Duncit IG/,
      /@asha\.k/,
      /Is Sunday open\?/,
      /Score 82 · Hot lead/,
      /Handle/,
      /Phone/,
      /Wants to host on Sunday\./,
    ])
      expect(row).toHaveTextContent(text);

    await press('social-chat-c1');
    expect(varsOf(CrmAppSocialChatThreadDocument)).toEqual({
      subject: 'VENUE_LEAD',
      id: 'v1',
      conversation_id: 'c1',
    });
    expect(await screen.findByText('Messages with Asha K')).toBeOnTheScreen();
    expect(screen.getByLabelText('From Asha K')).toHaveTextContent(/Hello/);
    expect(screen.getByLabelText('From us')).toHaveTextContent(/Yes, 8 spots/);
    expect(screen.getByText('Sent by Dee')).toBeOnTheScreen();

    await press('social-chat-back');
    expect(screen.getByTestId('social-chat-c1')).toBeOnTheScreen();
    expect(screen.queryByTestId('social-chat-thread')).toBeNull();
  });

  it('asks whether each chat is mapped to the lead, and marks the one that is', async () => {
    answers.set(CrmAppSocialChatsDocument, () => ({
      socialChatHistory: [chat({ mapped: true }), chat({ conversation_id: 'c2' })],
    }));
    tab();
    expect(await screen.findByTestId('social-chat-c1')).toHaveTextContent(/Mapped to this lead/);
    expect(screen.getByTestId('social-chat-c2')).not.toHaveTextContent(/Mapped to this lead/);
    expect(print(CrmAppSocialChatsDocument)).toMatch(/\bmapped\b/);
  });

  it('says when nothing matches', async () => {
    answers.set(CrmAppSocialChatsDocument, () => ({ socialChatHistory: [] }));
    tab();
    expect(
      await screen.findByText('No social chats match this person’s handle, phone or email.'),
    ).toBeOnTheScreen();
  });

  it('says why the chats could not be read, and reads them again', async () => {
    answers.set(CrmAppSocialChatsDocument, () => {
      throw new Error('Access Denied');
    });
    tab();
    expect(await screen.findByText('Access Denied')).toBeOnTheScreen();
    answers.set(CrmAppSocialChatsDocument, () => ({ socialChatHistory: [chat()] }));
    await press('state-retry');
    expect(await screen.findByTestId('social-chat-c1')).toBeOnTheScreen();
  });

  it('names an unknown person and says when a chat has no stored messages', async () => {
    answers.set(CrmAppSocialChatsDocument, () => ({
      socialChatHistory: [chat({ participant: nameless })],
    }));
    answers.set(CrmAppSocialChatThreadDocument, () => ({ socialChatHistoryThread: [] }));
    tab();
    await screen.findByTestId('social-chat-c1');
    await press('social-chat-c1');
    expect(await screen.findByText('Messages with Unknown person')).toBeOnTheScreen();
    expect(screen.getByText('No messages are stored for this chat.')).toBeOnTheScreen();
  });
});

describe('a WhatsApp lead', () => {
  it('has Chats as its last tab, asking for its own social chats', async () => {
    answers.set(CrmAppUserLeadDocument, () => ({
      waUserLead: { id: 'u1', phone: '919811000001', name: 'Asha', push_name: '' },
    }));
    renderWithTheme(<UserLeadDetailScreen />);
    const tabs = await screen.findAllByTestId(/^user-lead-tab-/);
    expect(tabs.at(-1)?.props.testID).toBe('user-lead-tab-chats');
    await press('user-lead-tab-chats');
    expect(await screen.findByTestId('social-chat-c1')).toBeOnTheScreen();
    expect(varsOf(CrmAppSocialChatsDocument)).toEqual({ subject: 'WA_LEAD', id: 'u1' });
  });
});

describe('ChatRow', () => {
  it('leaves out what is not known: the handle, the time, the score, the reason', () => {
    renderWithTheme(
      <ChatRow
        chat={chat({
          participant: nameless,
          last_message_at: null,
          last_message_text: '',
          chat_score: null,
          chat_label: null,
          chat_score_reason: '',
          matched_on: ['EMAIL', 'MARKETING_LEAD'],
        })}
        onOpen={jest.fn()}
      />,
    );
    const row = screen.getByTestId('social-chat-c1');
    expect(row).toHaveTextContent(/Unknown person/);
    expect(row).toHaveTextContent(/No message yet/);
    expect(row).toHaveTextContent(/Email/);
    expect(row).toHaveTextContent(/Marketing lead/);
    expect(row).not.toHaveTextContent(/Score|@|2026/);
  });

  it('shows the person’s picture, or their initials without one or when it will not load', () => {
    const HIDDEN = { includeHiddenElements: true };
    const face = { ...nameless, name: 'Asha K', avatar_url: 'https://cdn.example/asha.jpg' };
    const { unmount } = renderWithTheme(
      <ChatRow chat={chat({ participant: face })} onOpen={jest.fn()} />,
    );
    const picture = screen.getByTestId('lead-avatar-image', HIDDEN);
    expect(picture.props.source).toEqual({ uri: 'https://cdn.example/asha.jpg' });
    act(() => picture.props.onError());
    expect(screen.getByTestId('lead-avatar-initials', HIDDEN)).toHaveTextContent('AK');
    unmount();
    renderWithTheme(
      <ChatRow
        chat={chat({ participant: { ...face, avatar_url: 'javascript:alert(1)' } })}
        onOpen={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('lead-avatar-image', HIDDEN)).toBeNull();
    expect(screen.getByTestId('lead-avatar-initials', HIDDEN)).toBeOnTheScreen();
  });

  it('says a chat is mapped to the lead first, before what it matched on', () => {
    const { unmount } = renderWithTheme(
      <ChatRow chat={chat({ mapped: true })} onOpen={jest.fn()} />,
    );
    expect(screen.getByTestId('social-chat-c1')).toHaveTextContent(
      /Matched on.*Mapped to this lead.*Handle.*Phone/,
    );
    unmount();
    renderWithTheme(<ChatRow chat={chat({ mapped: true, matched_on: [] })} onOpen={jest.fn()} />);
    expect(screen.getByText('Mapped to this lead')).toBeOnTheScreen();
    expect(screen.queryByText('Handle')).toBeNull();
  });

  it('says nothing of a mapping for a chat that only matched', () => {
    renderWithTheme(<ChatRow chat={chat()} onOpen={jest.fn()} />);
    expect(screen.queryByText('Mapped to this lead')).toBeNull();
    expect(screen.getByText('Handle')).toBeOnTheScreen();
  });

  it('shows a score without a label on its own', () => {
    renderWithTheme(
      <ChatRow chat={chat({ chat_label: null, chat_score: 0 })} onOpen={jest.fn()} />,
    );
    expect(screen.getByText('Score 0')).toBeOnTheScreen();
  });
});

describe('ChatMessageBubble', () => {
  const bubble = (over: Partial<ChatMessage>) =>
    renderWithTheme(<ChatMessageBubble message={message(over)} name="Asha" />);

  it('shows a picture, a link for any other file, the place and how often each link was opened', () => {
    bubble({
      direction: 'OUT',
      attachments: [
        { type: 'image', url: 'https://cdn.example/p.jpg', name: 'p.jpg' },
        { type: 'file', url: 'https://cdn.example/menu.pdf', name: '' },
      ],
      location: { latitude: 19.07, longitude: 72.87, label: 'Bandra' },
      links: [
        { id: 'l1', url: 'https://a.in', clicks: 1 },
        { id: 'l2', url: 'https://b.in', clicks: 3 },
      ],
      automated: true,
    });
    expect(screen.getAllByTestId('wa-image')).toHaveLength(1);
    expect(screen.getByLabelText('Image sent to Asha')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Open Attachment'));
    expect(Linking.openURL).toHaveBeenCalledWith('https://cdn.example/menu.pdf');
    fireEvent.press(screen.getByLabelText('Open Bandra on the map'));
    expect(Linking.openURL).toHaveBeenCalledWith(mapHref(19.07, 72.87));
    expect(screen.getByText('https://a.in · 1 click')).toBeOnTheScreen();
    expect(screen.getByText('https://b.in · 3 clicks')).toBeOnTheScreen();
    expect(screen.getByText('Auto-reply')).toBeOnTheScreen();
  });

  it('never loads an address that is not a web one, names a place without a label, and leaves out a missing time', () => {
    bubble({
      text: '',
      sent_at: null,
      attachments: [{ type: 'image', url: 'javascript:alert(1)', name: '' }],
      location: { latitude: 1, longitude: 2, label: '' },
    });
    expect(screen.queryByTestId('wa-image')).toBeNull();
    expect(screen.getByText('Attachment')).toBeOnTheScreen();
    expect(screen.getByLabelText('Open Location on the map')).toBeOnTheScreen();
    expect(screen.queryByText(/2026/)).toBeNull();
  });

  it('keeps only a line for a deleted message, and says why a failed one was not sent', () => {
    const { unmount } = bubble({ deleted_at: '2026-11-29T11:00:00.000Z' });
    expect(screen.getByText('This message was deleted.')).toBeOnTheScreen();
    expect(screen.queryByText('Hello')).toBeNull();
    unmount();
    bubble({ direction: 'OUT', status: 'FAILED', error: 'Window closed' });
    expect(screen.getByText('Not sent: Window closed')).toBeOnTheScreen();
  });
});

describe('the chats’ values', () => {
  it('reads a person’s name, then their handle, then nothing', () => {
    expect(personOf(chat())).toBe('Asha K');
    expect(personOf(chat({ participant: { ...nameless, username: 'asha.k' } }))).toBe('asha.k');
    expect(personOf(chat({ participant: nameless }))).toBe('');
  });

  it('reads a file’s preview from the network’s own word or its MIME type', () => {
    expect(
      ['image', 'STICKER', 'image/png', 'video/mp4', 'audio', 'share', ''].map((type) =>
        previewKindOf(type),
      ),
    ).toEqual(['IMAGE', 'IMAGE', 'IMAGE', 'VIDEO', 'AUDIO', null, null]);
  });
});
