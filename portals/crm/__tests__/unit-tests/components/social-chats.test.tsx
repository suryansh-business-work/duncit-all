import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import type { SocialChatMatch, SocialPlatform } from '@duncit/gql-types';
import ChatAttachment from '@/components/social-chats/ChatAttachment';
import ChatBubble, { type ChatMessage } from '@/components/social-chats/ChatBubble';
import ChatListItem from '@/components/social-chats/ChatListItem';
import NetworkIcon from '@/components/social-chats/NetworkIcon';
import SocialChatsSection from '@/components/social-chats/SocialChatsSection';
import { attachmentKindOf, mapHref, personOf } from '@/components/social-chats/socialChatLabels';
import { socialChatsTab } from '@/components/social-chats/socialChatsTab';
import { SOCIAL_CHAT_HISTORY, SOCIAL_CHAT_HISTORY_THREAD } from '@/components/social-chats/socialChats.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';

vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (value: string) => `fmt:${value}` }),
}));

const chat = (over: Partial<SocialChatMatch> = {}): SocialChatMatch => ({
  __typename: 'SocialChatMatch',
  conversation_id: 'c1',
  platform: 'INSTAGRAM',
  account_name: 'Duncit IG',
  participant: {
    __typename: 'SocialConversationParticipant',
    external_id: 'igsid-1',
    username: 'asha.k',
    name: 'Asha K',
    avatar_url: 'https://cdn.example/a.jpg',
    profile_url: 'https://www.instagram.com/asha.k',
  },
  last_message_at: '2026-11-29T10:00:00.000Z',
  last_message_text: 'Is Sunday open?',
  status: 'OPEN',
  chat_score: 82,
  chat_label: 'HOT_LEAD',
  chat_score_reason: 'Wants to host on Sunday.',
  matched_on: ['HANDLE', 'PHONE'],
  mapped: false,
  ...over,
});

const person = (over: Partial<SocialChatMatch['participant']>): Pick<SocialChatMatch, 'participant'> => ({
  participant: { ...chat().participant, ...over },
});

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
/** The message as the API answers it. */
const stored = (one: ChatMessage) => ({ __typename: 'SocialMessage', ...one });

const listMock = (chats: SocialChatMatch[]): MockedResponse => ({
  request: { query: SOCIAL_CHAT_HISTORY, variables: { subject: 'HOST_LEAD', id: 'h1' } },
  result: { data: { socialChatHistory: chats } },
});
const listError = (text: string): MockedResponse => ({
  request: { query: SOCIAL_CHAT_HISTORY, variables: { subject: 'HOST_LEAD', id: 'h1' } },
  result: { errors: [new GraphQLError(text)] },
});
const threadVars = (conversation_id: string) => ({ subject: 'HOST_LEAD', id: 'h1', conversation_id });
const threadMock = (messages: ChatMessage[], conversationId = 'c1'): MockedResponse => ({
  request: { query: SOCIAL_CHAT_HISTORY_THREAD, variables: threadVars(conversationId) },
  result: { data: { socialChatHistoryThread: messages.map((one) => stored(one)) } },
});

const renderSection = (mocks: MockedResponse[]) => renderWithApollo(<SocialChatsSection subject="HOST_LEAD" id="h1" />, mocks);

describe('SocialChatsSection', () => {
  it('lists the chats with who, where, the score and why each is theirs, and opens the one picked', async () => {
    const second = chat({ conversation_id: 'c2', platform: 'X', account_name: 'Duncit X', participant: { ...chat().participant, name: '', username: 'asha_x' } });
    renderSection([listMock([chat(), second]), threadMock([message(), message({ id: 'm2', direction: 'OUT', text: 'Yes, 8 spots', status: 'SENT', sent_by_name: 'Dee' })])]);
    expect(screen.getByRole('status', { name: /Loading/ })).toBeInTheDocument();
    const list = await screen.findByRole('group', { name: 'Social chats' });
    const row = within(list).getByTestId('social-chat-c1');
    expect(row).toHaveTextContent('Asha K');
    expect(row).toHaveTextContent('Instagram · Duncit IG');
    expect(row).toHaveTextContent('@asha.k');
    expect(row).toHaveTextContent('Is Sunday open?');
    expect(row).toHaveTextContent('fmt:2026-11-29T10:00:00.000Z');
    expect(row).toHaveTextContent('Score 82 · Hot lead');
    expect(row).toHaveTextContent('Wants to host on Sunday.');
    expect(row).toHaveTextContent('Matched onHandlePhone');
    expect(within(row).queryByTestId('social-chat-mapped')).not.toBeInTheDocument();
    expect(row).toHaveAttribute('aria-pressed', 'false');
    expect(within(list).getByTestId('social-chat-c2')).toHaveTextContent('X · Duncit X');
    expect(screen.getByText('Pick a chat to read its messages.')).toBeInTheDocument();

    fireEvent.click(row);
    const thread = await screen.findByRole('log', { name: 'Messages with Asha K' });
    expect(row).toHaveAttribute('aria-pressed', 'true');
    expect(within(thread).getByRole('article', { name: 'From Asha K' })).toHaveTextContent('Hello');
    expect(within(thread).getByRole('article', { name: 'From us' })).toHaveTextContent('Yes, 8 spots');
    expect(within(thread).getByText('Sent by Dee')).toBeInTheDocument();
  });

  it('says when nothing matches', async () => {
    renderSection([listMock([])]);
    expect(await screen.findByTestId('social-chats-empty')).toHaveTextContent('No social chats match this person’s handle, phone or email.');
  });

  it('shows why the chats could not be read, and reads them again', async () => {
    renderSection([listError('Access Denied'), listMock([chat()])]);
    expect(await screen.findByTestId('social-chats-error')).toHaveTextContent('Access Denied');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('social-chat-c1')).toBeInTheDocument();
  });

  it('names an unknown person, says when a chat has no stored messages, and retries one that failed', async () => {
    const nameless = chat({ conversation_id: 'c9', participant: { ...chat().participant, name: '', username: '' } });
    renderSection([
      listMock([nameless]),
      { request: { query: SOCIAL_CHAT_HISTORY_THREAD, variables: threadVars('c9') }, result: { errors: [new GraphQLError('This chat is not this person’s')] } },
      threadMock([], 'c9'),
    ]);
    fireEvent.click(await screen.findByTestId('social-chat-c9'));
    expect(await screen.findByTestId('social-chats-error')).toHaveTextContent('This chat is not this person’s');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No messages are stored for this chat.')).toBeInTheDocument();
    expect(screen.getByTestId('social-chat-c9')).toHaveTextContent('Unknown person');
  });
});

describe('a chat mapped to the lead', () => {
  it('says so first, before what it matched on, from what the server answers', async () => {
    const matched = chat({ conversation_id: 'c2', participant: { ...chat().participant, name: 'Ravi' } });
    renderSection([listMock([chat({ mapped: true }), matched])]);
    const row = await screen.findByTestId('social-chat-c1');
    expect(row).toHaveTextContent('Matched onMapped to this leadHandlePhone');
    expect(within(row).getByTestId('social-chat-mapped')).toHaveClass('MuiChip-colorSuccess');
    expect(within(screen.getByTestId('social-chat-c2')).queryByText('Mapped to this lead')).not.toBeInTheDocument();
  });

  it('says so on its own when nothing on the lead matches the chat', () => {
    render(<ChatListItem chat={chat({ mapped: true, matched_on: [] })} selected={false} onSelect={vi.fn()} />);
    const row = screen.getByTestId('social-chat-c1');
    expect(row).toHaveTextContent('Matched onMapped to this lead');
    for (const other of ['Handle', 'Phone', 'Email', 'Marketing lead']) expect(within(row).queryByText(other)).not.toBeInTheDocument();
  });
});

describe('ChatListItem', () => {
  it('leaves out what is not known: the handle, the time, the score, the reason', () => {
    const bare = chat({
      participant: { ...chat().participant, username: '', avatar_url: '' },
      last_message_at: null,
      last_message_text: '',
      chat_score: null,
      chat_label: null,
      chat_score_reason: '',
      matched_on: ['MARKETING_LEAD', 'EMAIL'],
    });
    render(<ChatListItem chat={bare} selected onSelect={vi.fn()} />);
    const row = screen.getByTestId('social-chat-c1');
    expect(row).toHaveTextContent('No message yet');
    expect(row).toHaveTextContent('Marketing lead');
    expect(row).toHaveTextContent('Email');
    expect(row).not.toHaveTextContent('@');
    expect(row).not.toHaveTextContent('Score');
    expect(row).not.toHaveTextContent('fmt:');
    expect(row.querySelector('img')).toBeNull();
  });

  it('shows a score without a label on its own, and hands back the chat it was pressed on', () => {
    const onSelect = vi.fn();
    render(<ChatListItem chat={chat({ chat_label: null, chat_score: 0 })} selected={false} onSelect={onSelect} />);
    expect(screen.getByText('Score 0')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('social-chat-c1'));
    expect(onSelect).toHaveBeenCalledWith('c1');
  });
});

describe('ChatBubble', () => {
  it('shows files, a place and how often each tracked link was opened', () => {
    render(
      <ChatBubble
        name="Asha"
        message={message({
          direction: 'OUT',
          attachments: [{ type: 'image', url: 'https://cdn.example/p.jpg', name: 'p.jpg' }],
          location: { latitude: 19.07, longitude: 72.87, label: 'Bandra' },
          links: [
            { id: 'l1', url: 'https://mweb.duncit.com/pod/1', short_url: 'https://duncit.com/a', clicks: 1, last_clicked_at: null },
            { id: 'l2', url: 'https://x.in', short_url: 'https://duncit.com/b', clicks: 3, last_clicked_at: null },
          ],
          automated: true,
        })}
      />,
    );
    expect(screen.getByRole('img', { name: 'Image sent to Asha' })).toHaveAttribute('src', 'https://cdn.example/p.jpg');
    expect(screen.getByRole('link', { name: 'Open Bandra on the map' })).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=19.07,72.87');
    expect(screen.getByText('https://mweb.duncit.com/pod/1 · 1 click')).toBeInTheDocument();
    expect(screen.getByText('https://x.in · 3 clicks')).toBeInTheDocument();
    expect(screen.getByText('Auto-reply')).toBeInTheDocument();
  });

  it('names a place that has no label, and leaves out a time nobody sent', () => {
    render(<ChatBubble name="Asha" message={message({ text: '', sent_at: null, location: { latitude: 1, longitude: 2, label: '' } })} />);
    expect(screen.getByRole('link', { name: 'Open Location on the map' })).toBeInTheDocument();
    expect(screen.queryByText(/^fmt:/)).toBeNull();
  });

  it('keeps only a line for a deleted message, and says why a failed one was not sent', () => {
    const { unmount } = render(<ChatBubble name="Asha" message={message({ deleted_at: '2026-11-29T11:00:00.000Z' })} />);
    expect(screen.getByTestId('social-chat-message-m1')).toHaveTextContent('This message was deleted.');
    expect(screen.queryByText('Hello')).toBeNull();
    unmount();
    render(<ChatBubble name="Asha" message={message({ direction: 'OUT', status: 'FAILED', error: 'Window closed' })} />);
    expect(screen.getByText('Not sent: Window closed')).toBeInTheDocument();
  });
});

describe('ChatAttachment', () => {
  const show = (type: string, url = 'https://cdn.example/f', name = '') => render(<ChatAttachment file={{ type, url, name }} imageAlt="Image from Asha" />);

  it('plays video and audio, and links any other file by its name', () => {
    show('video/mp4');
    expect(screen.getByLabelText('Video')).toHaveAttribute('src', 'https://cdn.example/f');
    show('audio');
    expect(screen.getByLabelText('Audio').tagName).toBe('AUDIO');
    show('file', 'https://cdn.example/menu.pdf', 'menu.pdf');
    const link = screen.getByRole('link', { name: 'Open menu.pdf' });
    expect(link).toHaveAttribute('href', 'https://cdn.example/menu.pdf');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('never loads an address that is not a web one', () => {
    show('image', 'javascript:alert(1)');
    expect(screen.getByText('Attachment')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('the chats’ labels', () => {
  it('reads a person’s name, then their handle, then nothing', () => {
    expect(personOf(person({}))).toBe('Asha K');
    expect(personOf(person({ name: '' }))).toBe('asha.k');
    expect(personOf(person({ name: '', username: '' }))).toBe('');
  });

  it('reads a file’s kind from the network’s own word or its MIME type', () => {
    expect(['image', 'STICKER', 'image/png', 'video', 'audio/mpeg', 'share', ''].map((type) => attachmentKindOf(type))).toEqual([
      'image',
      'image',
      'image',
      'video',
      'audio',
      'file',
      'file',
    ]);
    expect(mapHref(-1.5, 2)).toBe('https://www.google.com/maps/search/?api=1&query=-1.5,2');
  });

  it('draws a mark for every network, hidden from screen readers', () => {
    const networks: SocialPlatform[] = ['INSTAGRAM', 'FACEBOOK', 'THREADS', 'YOUTUBE', 'LINKEDIN', 'X'];
    const { container } = render(
      <>
        {networks.map((platform) => (
          <NetworkIcon key={platform} platform={platform} />
        ))}
      </>,
    );
    const marks = [...container.querySelectorAll('svg')];
    expect(marks).toHaveLength(6);
    expect(marks.every((mark) => mark.getAttribute('aria-hidden') === 'true')).toBe(true);
  });
});

describe('socialChatsTab', () => {
  it('is the Chats tab of the lead it was made for', async () => {
    const tab = socialChatsTab('HOST_LEAD', 'h1', (key: string) => (key === 'socialChats.tab' ? 'Chats' : key));
    expect(tab).toMatchObject({ value: 'chats', label: 'Chats' });
    renderWithApollo(<>{tab.render()}</>, [listMock([chat()])]);
    expect(await screen.findByTestId('social-chat-c1')).toHaveTextContent('Asha K');
  });
});
