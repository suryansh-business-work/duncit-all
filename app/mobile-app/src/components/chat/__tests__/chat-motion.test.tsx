import { motion } from '@duncit/auth-tokens';
import { act, fireEvent, renderHook, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { AccessibilityInfo, Animated, Text, type ScrollView } from 'react-native';

import { ChatComposer } from '@/components/chat/ChatComposer';
import { ChatEntrance } from '@/components/chat/ChatEntrance';
import { ChatMessageList } from '@/components/chat/ChatMessageList';
import { ChatReactionRow } from '@/components/chat/ChatReactionRow';
import { PodMessageType } from '@/generated/graphql/graphql';
import type { ChatMessage } from '@/hooks/useChat';
import type { ChatHistory } from '@/hooks/useChatHistory';
import { useFreshLines } from '@/hooks/useFreshLines';
import { renderWithProviders, TestProviders } from '@/utils/test-utils';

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

const reduceMotion = (on: boolean) =>
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(on);

/** How many whole bodies have risen in (PageRise) since the spy was set or cleared. */
const rises = (timing: jest.SpyInstance) =>
  timing.mock.calls.filter(([, config]) => config.duration === motion.base && config.delay === 0)
    .length;

afterEach(() => jest.restoreAllMocks());

describe('what animates', () => {
  it('only lines sent after the room opened', () => {
    const { result, rerender } = renderHook(
      ({ lines, loading }: { lines: { createdAt: string }[]; loading: boolean }) =>
        useFreshLines(lines, loading),
      { initialProps: { lines: [], loading: true } as never, wrapper: TestProviders },
    );
    expect(result.current('2026-08-29T10:00:00.000Z')).toBe(false);
    rerender({ lines: [{ createdAt: '2026-08-29T10:00:00.000Z' }], loading: false });
    expect(result.current('2026-08-29T10:00:00.000Z')).toBe(false);
    expect(result.current('2026-08-29T10:00:01.000Z')).toBe(true);
  });

  it('counts every line as new in a room that opened empty', () => {
    const { result } = renderHook(() => useFreshLines([], false), { wrapper: TestProviders });
    expect(result.current('2026-08-29T10:00:00.000Z')).toBe(true);
  });

  it('brings the log in once, then only a newly sent line, never the log again', () => {
    const timing = jest.spyOn(Animated, 'timing');
    const view = renderWithProviders(list([message('a')]));
    expect(rises(timing)).toBe(1);
    timing.mockClear();
    view.rerender(list([message('a'), message('b', { createdAt: '2026-08-29T10:05:00.000Z' })]));
    expect(timing).toHaveBeenCalled();
    expect(rises(timing)).toBe(0);
    expect(screen.getByText('text b')).toBeOnTheScreen();
  });

  it.each([
    ['rise', false],
    ['pop', false],
    ['rise', true],
    ['pop', true],
  ] as const)('keeps its content on a %s with reduced motion %s', async (kind, reduced) => {
    reduceMotion(reduced);
    renderWithProviders(
      <ChatEntrance kind={kind}>
        <Text>new thing</Text>
      </ChatEntrance>,
    );
    await act(async () => {});
    expect(screen.getByText('new thing')).toBeOnTheScreen();
  });

  it('pops in a reaction added while the line is on screen, and shows nothing with none', () => {
    const timing = jest.spyOn(Animated, 'timing');
    const row = (emojis: string[]) => (
      <ChatReactionRow messageId="m" reactions={emojis.map((emoji) => ({ user_id: 'x', emoji }))} />
    );
    const view = renderWithProviders(row([]));
    expect(screen.queryByTestId('reaction-m-👍')).toBeNull();
    view.rerender(row(['👍']));
    expect(screen.getByTestId('reaction-m-👍')).toBeOnTheScreen();
    expect(timing).toHaveBeenCalledTimes(1);
  });

  it.each([
    [false, 1],
    [true, 0],
  ])('bounces send unless motion is reduced (%s)', async (reduced, bounces) => {
    reduceMotion(reduced);
    const spring = jest.spyOn(Animated, 'spring');
    const onSend = jest.fn();
    renderWithProviders(
      <ChatComposer
        value="hi"
        onChangeText={jest.fn()}
        onSend={onSend}
        onPickImage={jest.fn()}
        onToggleEmoji={jest.fn()}
        sending={false}
      />,
    );
    await act(async () => {});
    fireEvent.press(screen.getByTestId('chat-send'));
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(spring).toHaveBeenCalledTimes(bounces);
  });
});
