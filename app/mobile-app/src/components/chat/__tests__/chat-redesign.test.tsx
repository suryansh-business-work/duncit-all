import { fireEvent, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { type ScrollView } from 'react-native';

import { ChatAvatar } from '@/components/chat/ChatAvatar';
import { ChatDayPill } from '@/components/chat/ChatDayPill';
import { ChatMessageBubble } from '@/components/chat/ChatMessageBubble';
import { ChatMessageList } from '@/components/chat/ChatMessageList';
import { ChatRoomHeaderBar } from '@/components/chat/ChatRoomHeaderBar';
import { PodMessageType } from '@/generated/graphql/graphql';
import type { ChatMessage } from '@/hooks/useChat';
import type { ChatHistory } from '@/hooks/useChatHistory';
import { appFormatter } from '@/utils/app-formatter';
import { dayLabel, relativeDay } from '@/utils/support-chat';
import { renderWithProviders } from '@/utils/test-utils';

const history: ChatHistory = {
  hasOlder: false,
  loadingOlder: false,
  olderFailed: false,
  startHistory: jest.fn(),
  loadOlder: jest.fn(),
  onScroll: jest.fn(),
};

const message = (id: string, over: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  pod_id: 'p1',
  club_id: null,
  user_id: 'u1',
  user_name: 'Asha',
  user_photo: null,
  type: PodMessageType.Text,
  text: `text ${id}`,
  image_url: null,
  reactions: [],
  deleted: false,
  createdAt: '2026-08-29T10:00:00.000Z',
  reply_to_id: null,
  reply_to: null,
  mentions: [],
  mention_users: [],
  ...over,
});

const list = (messages: ChatMessage[], isLoading = false, listRef = createRef<ScrollView>()) => (
  <ChatMessageList
    listRef={listRef}
    isLoading={isLoading}
    messages={messages}
    history={history}
    meId="me"
  />
);

afterEach(() => jest.restoreAllMocks());

describe('a run of messages', () => {
  it('names the sender on the first line and shows their face on the last', () => {
    renderWithProviders(list([message('a'), message('b')]));
    expect(screen.getAllByText('Asha')).toHaveLength(1);
    expect(screen.getAllByTestId('chat-avatar', { includeHiddenElements: true })).toHaveLength(1);
  });

  it('shows one day pill per day', () => {
    renderWithProviders(
      list([message('a'), message('b'), message('c', { createdAt: '2026-08-30T10:00:00.000Z' })]),
    );
    const { formatDate } = appFormatter(undefined);
    expect(screen.getByText(formatDate('2026-08-29T10:00:00.000Z'))).toBeOnTheScreen();
    expect(screen.getByText(formatDate('2026-08-30T10:00:00.000Z'))).toBeOnTheScreen();
  });

  it('draws no face beside my own bubble', () => {
    renderWithProviders(<ChatMessageBubble message={message('a')} mine />);
    expect(screen.queryByTestId('chat-avatar')).toBeNull();
    expect(screen.queryByText('Asha')).toBeNull();
  });

  it('falls back to a question mark for a sender with no name', () => {
    renderWithProviders(
      <ChatMessageBubble message={message('a', { user_name: '' })} mine={false} />,
    );
    expect(screen.getByTestId('chat-avatar', { includeHiddenElements: true })).toHaveTextContent(
      '?',
    );
  });

  it('uses the photo when there is one', () => {
    renderWithProviders(<ChatAvatar name="Asha" photo="https://cdn/a.png" />);
    expect(
      screen.getByTestId('chat-avatar', { includeHiddenElements: true }),
    ).not.toHaveTextContent('A');
  });
});

describe('jumping to the answered line', () => {
  it('scrolls to where the original was laid out', () => {
    const listRef = createRef<ScrollView>();
    const reply = message('b', {
      reply_to: { id: 'a', user_name: 'Asha', text: 'text a', type: PodMessageType.Text },
    } as Partial<ChatMessage>);
    renderWithProviders(list([message('a'), reply], false, listRef));
    const scrollTo = jest.spyOn(listRef.current as ScrollView, 'scrollTo');
    fireEvent(screen.getByTestId('chat-line-a'), 'layout', {
      nativeEvent: { layout: { y: 300 } },
    });
    fireEvent.press(screen.getByTestId('chat-quote-a'));
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ animated: true }));
  });
});

describe('room header', () => {
  it.each([
    [true, 'Club chat · tap to open club'],
    [false, 'Pod chat · tap to open pod'],
  ])('says what the room is (club: %s)', (isClub, hint) => {
    const onOpenPod = jest.fn();
    renderWithProviders(
      <ChatRoomHeaderBar
        title="Cricket Champs"
        isClub={isClub}
        onBack={jest.fn()}
        onOpenPod={onOpenPod}
      />,
    );
    expect(screen.getByText(hint)).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText(`Cricket Champs, ${hint}`));
    expect(onOpenPod).toHaveBeenCalled();
  });
});

describe('day names', () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-08-30T12:00:00.000Z')));
  afterEach(() => jest.useRealTimers());

  it.each([
    ['2026-08-30T08:00:00.000Z', 'TODAY', 'Today'],
    ['2026-08-29T08:00:00.000Z', 'YESTERDAY', 'Yesterday'],
    ['2026-08-20T08:00:00.000Z', null, '20 Aug 2026'],
  ])('reads %s', (iso, day, label) => {
    expect(relativeDay(iso)).toBe(day);
    expect(dayLabel(iso)).toBe(label);
  });

  it('names nothing for a date it cannot read', () => {
    expect(relativeDay('nope')).toBeNull();
    expect(dayLabel('nope')).toBe('');
  });

  it.each([
    ['2026-08-30T08:00:00.000Z', 'Today'],
    ['2026-08-29T08:00:00.000Z', 'Yesterday'],
  ])('writes the pill for %s', (iso, label) => {
    renderWithProviders(<ChatDayPill iso={iso} timeZone="Asia/Kolkata" />);
    expect(screen.getByText(label)).toBeOnTheScreen();
  });
});
