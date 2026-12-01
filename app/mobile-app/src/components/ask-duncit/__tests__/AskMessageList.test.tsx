import { Text } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import type { AskDuncitActionView, AskDuncitMessageView } from '@duncit/utils';

import { AskMessageList } from '@/components/ask-duncit/AskMessageList';
import { renderWithProviders } from '@/utils/test-utils';

/** The native twin of mWeb's conversation tests: what each message shows, and where each press goes. */

const message = (over: Partial<AskDuncitMessageView> = {}): AskDuncitMessageView => ({
  id: 'm1',
  role: 'assistant',
  content: 'Three pods are near you',
  status: 'COMPLETE',
  attachments: [],
  tool_calls: [],
  actions: [],
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});
const question = message({
  id: 'q1',
  role: 'user',
  content: 'Pods near me?',
  attachments: [{ url: 'https://ik.test/a.png', kind: 'IMAGE', name: 'a.png' }],
});
const action = (over: Partial<AskDuncitActionView> = {}): AskDuncitActionView => ({
  id: 'a1',
  tool: 'pods_follow_pod',
  tool_title: 'Follow pod',
  risk: 'WRITE',
  args_preview: '{}',
  status: 'PENDING',
  error_message: '',
  can_rollback: false,
  expires_at: new Date(Date.now() + 60_000).toISOString(),
  ...over,
});

const calls = {
  onLoadOlder: jest.fn(),
  onDecide: jest.fn(),
  onRollback: jest.fn(),
  onRate: jest.fn(),
  onSpeak: jest.fn(),
};

const show = (
  messages: AskDuncitMessageView[],
  over: Partial<Parameters<typeof AskMessageList>[0]> = {},
) =>
  renderWithProviders(
    <AskMessageList
      messages={messages}
      hasMore={false}
      loadingOlder={false}
      canRollback
      voice
      speakingId={null}
      empty={<Text>Ask me anything</Text>}
      {...calls}
      {...over}
    />,
  );

beforeEach(() => Object.values(calls).forEach((call) => call.mockReset()));

describe('an empty conversation', () => {
  it('offers what to ask, and a spinner instead while one is still loading', () => {
    const empty = show([]);
    expect(screen.getByText('Ask me anything')).toBeOnTheScreen();
    empty.unmount();
    show([], { loadingOlder: true });
    expect(screen.getByLabelText('Loading earlier messages…')).toBeOnTheScreen();
    expect(screen.queryByText('Ask me anything')).toBeNull();
  });
});

describe('each message', () => {
  it('shows what was attached to a question', () => {
    show([question]);
    expect(screen.getByText('Pods near me?')).toBeOnTheScreen();
    expect(screen.getByText('a.png')).toBeOnTheScreen();
    expect(screen.queryByTestId('ask-duncit-copy')).toBeNull();
  });

  it('says what went wrong after the words already written, and what was stopped', () => {
    show([
      message({ id: 'm2', status: 'FAILED', content: 'Half', error_code: 'NETWORK' }),
      message({ id: 'm3', status: 'STOPPED', content: 'Half of it' }),
    ]);
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(screen.getByText('Stopped')).toBeOnTheScreen();
  });

  it('names its sources, and an answer it is not sure of', () => {
    show([message({ knowledge_refs: [{ id: 'k', title: 'Refunds' }], low_confidence: true })]);
    expect(screen.getByText(/Refunds/)).toBeOnTheScreen();
    expect(screen.getByText('Not fully sure — please double-check.')).toBeOnTheScreen();
  });

  it('rates, reads aloud and decides on its own message', () => {
    const undone = action({ id: 'a2', status: 'EXECUTED', can_rollback: true });
    show([question, message({ actions: [action(), undone], feedback_rating: 'UP' })]);
    fireEvent.press(screen.getByLabelText('Helpful'));
    fireEvent.press(screen.getByLabelText('Read aloud'));
    fireEvent.press(screen.getByTestId('ask-duncit-approve'));
    fireEvent.press(screen.getByTestId('ask-duncit-undo'));
    expect(calls.onRate).toHaveBeenCalledWith('m1', 'UP');
    expect(calls.onSpeak).toHaveBeenCalledWith('m1', 'Three pods are near you');
    expect(calls.onDecide).toHaveBeenCalledWith('a1', true);
    expect(calls.onRollback).toHaveBeenCalledWith('a2');
  });

  it('offers to stop the one being read aloud, and no reading at all without voice', () => {
    const speaking = show([message()], { speakingId: 'm1' });
    expect(screen.getByLabelText('Stop reading')).toBeOnTheScreen();
    speaking.unmount();
    show([message()], { voice: false });
    expect(screen.queryByLabelText('Read aloud')).toBeNull();
  });
});

describe('scrolling', () => {
  const list = () => screen.getByTestId('ask-duncit-messages');
  const scroll = (y: number) =>
    fireEvent.scroll(list(), {
      nativeEvent: {
        contentOffset: { x: 0, y },
        contentSize: { width: 400, height: 4000 },
        layoutMeasurement: { width: 400, height: 800 },
      },
    });

  it('offers the way back to the newest message only when the reader is far from it', () => {
    show([question, message()]);
    expect(screen.queryByTestId('ask-duncit-jump')).toBeNull();
    scroll(900);
    fireEvent.press(screen.getByTestId('ask-duncit-jump'));
    scroll(0);
    expect(screen.queryByTestId('ask-duncit-jump')).toBeNull();
  });

  it('asks for older messages once, and only when there are some', () => {
    const more = show([question, message()], { hasMore: true });
    fireEvent(list(), 'onEndReached');
    expect(calls.onLoadOlder).toHaveBeenCalledTimes(1);
    more.unmount();
    const busy = show([question], { hasMore: true, loadingOlder: true });
    fireEvent(list(), 'onEndReached');
    busy.unmount();
    show([question]);
    fireEvent(list(), 'onEndReached');
    expect(calls.onLoadOlder).toHaveBeenCalledTimes(1);
  });
});
