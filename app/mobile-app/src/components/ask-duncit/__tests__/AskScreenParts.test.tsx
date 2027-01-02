import { Animated, StyleSheet } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { motion } from '@duncit/auth-tokens';
import type { AskDuncitMessageView } from '@duncit/utils';

import { AskActionCard } from '@/components/ask-duncit/AskActionCard';
import { AskAssistantBody } from '@/components/ask-duncit/AskAssistantBody';
import { AskHistorySheet } from '@/components/ask-duncit/AskHistorySheet';
import { AskMicButton } from '@/components/ask-duncit/AskMicButton';
import { AskEmptyState } from '@/components/ask-duncit/AskSuggestions';
import { AskMessageBubble } from '@/components/ask-duncit/AskMessageBubble';
import { AskSuggestionCards } from '@/components/ask-duncit/AskSuggestionCards';
import { AskToolSteps } from '@/components/ask-duncit/AskToolSteps';
import { AskUnready } from '@/components/ask-duncit/AskUnready';
import { useAskHistory } from '@/components/ask-duncit/useAskHistory';
import { renderWithProviders } from '@/utils/test-utils';

/** The native twins of mWeb's opening cards, answer card and history screen tests. */

const mockGoBack = jest.fn();
jest.mock('@/hooks/useGoBack', () => ({ useGoBack: () => mockGoBack }));
jest.mock('@/components/ask-duncit/useAskHistory', () => ({ useAskHistory: jest.fn() }));

const hidden = { includeHiddenElements: true };

const message = (over: Partial<AskDuncitMessageView> = {}): AskDuncitMessageView => ({
  id: 'm1',
  role: 'assistant',
  content: 'Two pods this week',
  status: 'COMPLETE',
  attachments: [],
  tool_calls: [],
  actions: [],
  created_at: '2026-11-22T10:00:00.000Z',
  ...over,
});

const call = (name: string, status: string) =>
  ({ name, title: name, status }) as AskDuncitMessageView['tool_calls'][number];

/** How many whole bodies have risen in (PageRise) since the spy was set or cleared. */
const rises = (timing: jest.SpyInstance) =>
  timing.mock.calls.filter(([, config]) => config.duration === motion.base && config.delay === 0)
    .length;

describe('AskEmptyState', () => {
  it('raises the opening screen in once', () => {
    const timing = jest.spyOn(Animated, 'timing');
    renderWithProviders(<AskEmptyState name="Asha" />);
    expect(rises(timing)).toBe(1);
    expect(screen.getByTestId('ask-duncit-beta-hint')).toBeOnTheScreen();
    timing.mockRestore();
  });
});

describe('AskSuggestionCards', () => {
  const suggestions = [
    { id: 'near', label_key: 'askDuncit.suggestions.findPodsNearMe', label: null },
    { id: 'own', label_key: null, label: 'Diwali pods' },
  ];

  it('sends a card, with a hint only for the questions that have one', () => {
    const onPick = jest.fn();
    renderWithProviders(
      <AskSuggestionCards suggestions={suggestions} disabled={false} onPick={onPick} />,
    );
    const own = screen.getByTestId('ask-duncit-suggestion-own');
    expect(own.props['aria-label']).toBe('Diwali pods');
    expect(screen.getByTestId('ask-duncit-suggestion-near').props['aria-label']).toContain('. ');
    fireEvent.press(own);
    expect(onPick).toHaveBeenCalledWith('Diwali pods');
  });

  it('cannot be pressed while a message is being sent, and draws nothing with no questions', () => {
    const onPick = jest.fn();
    const view = renderWithProviders(
      <AskSuggestionCards suggestions={suggestions} disabled onPick={onPick} />,
    );
    fireEvent.press(screen.getByTestId('ask-duncit-suggestion-own'));
    expect(onPick).not.toHaveBeenCalled();
    view.unmount();
    renderWithProviders(<AskSuggestionCards suggestions={[]} disabled={false} onPick={onPick} />);
    expect(screen.queryByLabelText('Suggested questions')).toBeNull();
  });
});

describe('AskToolSteps', () => {
  it('lists what finished, is waiting or failed, and leaves the running step to the body', () => {
    renderWithProviders(
      <AskToolSteps
        calls={[
          call('Find pods', 'OK'),
          call('Follow pod', 'AWAITING_APPROVAL'),
          call('Read orders', 'ERROR'),
          call('Read club', 'RUNNING'),
        ]}
      />,
    );
    expect(screen.getByText(/^Find pods · /)).toBeTruthy();
    expect(screen.getByText(/^Follow pod · /)).toBeTruthy();
    expect(screen.getByText(/^Read orders · /)).toBeTruthy();
    expect(screen.queryByText(/^Read club/)).toBeNull();
  });

  it('draws nothing when there is no step to show', () => {
    renderWithProviders(<AskToolSteps calls={[call('Read club', 'RUNNING')]} />);
    expect(screen.queryByText(/Read club/)).toBeNull();
  });
});

describe('AskAssistantBody', () => {
  it('says it is thinking before any words, and names the step it is running', () => {
    const waiting = renderWithProviders(
      <AskAssistantBody message={message({ content: '', status: 'STREAMING' })} />,
    );
    expect(screen.getByText('Thinking…')).toBeTruthy();
    waiting.unmount();
    renderWithProviders(
      <AskAssistantBody
        message={message({ status: 'STREAMING', tool_calls: [call('Find pods', 'RUNNING')] })}
      />,
    );
    expect(screen.getByText('Two pods this week')).toBeTruthy();
    expect(screen.getByText('Find pods…')).toBeTruthy();
  });

  it('shows only the words once the answer is complete', () => {
    renderWithProviders(<AskAssistantBody message={message()} />);
    expect(screen.queryByText('Thinking…')).toBeNull();
  });
});

describe('AskMessageBubble layout', () => {
  const handlers = {
    onDecide: jest.fn(),
    onRollback: jest.fn(),
    onRate: jest.fn(),
    onSpeak: jest.fn(),
  };

  it('puts the answer and what can be done with it inside one card', () => {
    renderWithProviders(
      <AskMessageBubble
        message={message({
          status: 'STOPPED',
          knowledge_refs: [{ title: 'Refunds' }],
          attachments: [{ url: 'https://ik/r.pdf', kind: 'PDF', name: 'rules.pdf' }],
        } as never)}
        canRollback
        voice={false}
        speaking={false}
        {...handlers}
      />,
    );
    const card = screen.getByTestId('ask-duncit-answer');
    expect(card).toHaveTextContent(/Two pods this week/);
    expect(card).toHaveTextContent(/Refunds/);
    expect(card).toHaveTextContent(/rules\.pdf/);
    fireEvent.press(screen.getByLabelText('Helpful'));
    expect(handlers.onRate).toHaveBeenCalledWith('m1', 'UP');
  });

  it("draws the member's own words and files as a bubble, not a card", () => {
    renderWithProviders(
      <AskMessageBubble
        message={message({
          role: 'user',
          content: 'My ticket',
          attachments: [{ url: 'https://ik/t.pdf', kind: 'PDF', name: 't.pdf' }],
        })}
        canRollback
        voice={false}
        speaking={false}
        {...handlers}
      />,
    );
    expect(screen.getByText('My ticket')).toBeTruthy();
    expect(screen.getByText('t.pdf')).toBeTruthy();
    expect(screen.queryByTestId('ask-duncit-answer')).toBeNull();
  });
});

describe('AskActionCard for a change that cannot be taken back', () => {
  it('still offers both answers, and reports the approval', () => {
    const onDecide = jest.fn();
    renderWithProviders(
      <AskActionCard
        action={{
          id: 'a9',
          tool: 'x',
          tool_title: 'Delete my status',
          risk: 'DESTRUCTIVE',
          args_preview: '{}',
          status: 'PENDING',
          error_message: '',
          can_rollback: false,
          expires_at: new Date(Date.now() + 60_000).toISOString(),
        }}
        canRollback={false}
        onDecide={onDecide}
        onRollback={jest.fn()}
      />,
    );
    fireEvent.press(screen.getByTestId('ask-duncit-approve'));
    expect(onDecide).toHaveBeenCalledWith('a9', true);
  });
});

describe('AskMicButton', () => {
  const ground = (filled: boolean) => {
    const view = renderWithProviders(
      <AskMicButton off={false} filled={filled} onStart={jest.fn()} />,
    );
    const style = StyleSheet.flatten(screen.getByLabelText('Speak your message').props.style);
    view.unmount();
    return style?.backgroundColor;
  };

  it('is drawn in the brand colour only when it is the one action', () => {
    expect(ground(true)).not.toBe(ground(false));
  });

  it('is plain unless told otherwise', () => {
    renderWithProviders(<AskMicButton off={false} onStart={jest.fn()} />);
    const style = StyleSheet.flatten(screen.getByLabelText('Speak your message').props.style);
    expect(style?.backgroundColor).toBe(ground(false));
  });
});

describe('AskUnready', () => {
  it('keeps a way back while waiting, and offers a retry once it has failed', () => {
    const onRetry = jest.fn();
    const waiting = renderWithProviders(<AskUnready failed={false} onRetry={onRetry} />);
    fireEvent.press(screen.getByTestId('ask-duncit-back'));
    expect(mockGoBack).toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
    waiting.unmount();
    renderWithProviders(<AskUnready failed onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.press(screen.getByText('Try again'));
    expect(onRetry).toHaveBeenCalled();
  });
});

const chat = (id: string, title: string, last_message_at: string | null) => ({
  id,
  title,
  role_key: 'USER',
  status: 'OPEN',
  last_message_at,
});

function history(over: Record<string, unknown> = {}) {
  const value = {
    items: [chat('c1', 'Diwali pods', '2026-12-01T10:00:00.000Z'), chat('c2', '', null)],
    facts: [{ id: 'f1', text: 'Likes chess' }],
    loading: false,
    failed: false,
    hasMore: true,
    loadMore: jest.fn(),
    remove: jest.fn().mockResolvedValue(undefined),
    forget: jest.fn().mockResolvedValue(undefined),
    ...over,
  };
  jest.mocked(useAskHistory).mockReturnValue(value as unknown as ReturnType<typeof useAskHistory>);
  return value;
}

const sheet = (over: Partial<Parameters<typeof AskHistorySheet>[0]> = {}) => {
  const props = {
    open: true,
    activeId: 'c1',
    showMemory: true,
    onClose: jest.fn(),
    onOpenConversation: jest.fn(),
    onDeletedActive: jest.fn(),
    ...over,
  };
  renderWithProviders(<AskHistorySheet {...props} />);
  return props;
};

describe('AskHistorySheet', () => {
  it('opens, searches, pages and closes from the chats tab', () => {
    const value = history();
    const props = sheet();
    expect(screen.getByText('Chats 2+')).toBeTruthy();
    expect(screen.getByText('Memory 1')).toBeTruthy();
    expect(screen.getByText('New conversation')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Search conversations'), 'yoga');
    expect(useAskHistory).toHaveBeenLastCalledWith(true, true, 'yoga');
    fireEvent.press(screen.getByText('Diwali pods'));
    expect(props.onOpenConversation).toHaveBeenCalledWith('c1');
    fireEvent.press(screen.getByText('Show more'));
    expect(value.loadMore).toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('ask-duncit-back'));
    expect(props.onClose).toHaveBeenCalled();
  });

  it('deletes a chat only after it is confirmed', async () => {
    const value = history();
    const props = sheet();
    const [first] = screen.getAllByLabelText('Delete conversation');
    fireEvent.press(first as never);
    expect(value.remove).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('confirm-dialog-cancel'));
    expect(screen.queryByText('Delete this conversation?')).toBeNull();
    fireEvent.press(first as never);
    const buttons = screen.getAllByText('Delete conversation', hidden);
    await act(async () => fireEvent.press(buttons[buttons.length - 1] as never));
    expect(value.remove).toHaveBeenCalledWith('c1');
    expect(props.onDeletedActive).toHaveBeenCalledTimes(1);
  });

  it('says so when a delete fails, and leaves the open chat alone', async () => {
    history({ remove: jest.fn().mockRejectedValue(new Error('offline')) });
    const props = sheet();
    const [first] = screen.getAllByLabelText('Delete conversation');
    fireEvent.press(first as never);
    const buttons = screen.getAllByText('Delete conversation', hidden);
    await act(async () => fireEvent.press(buttons[buttons.length - 1] as never));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(props.onDeletedActive).not.toHaveBeenCalled();
  });

  it('lists what is remembered on its own tab, and forgets it', () => {
    const value = history();
    sheet();
    fireEvent.press(screen.getByTestId('ask-duncit-history-tab-memory'));
    fireEvent.press(screen.getByLabelText('Forget this'));
    expect(value.forget).toHaveBeenCalledWith('f1');
    expect(screen.queryByText('Diwali pods')).toBeNull();
  });

  it('says so when a fact could not be forgotten, and starts the next visit clean', async () => {
    history({ forget: jest.fn().mockRejectedValue(new Error('offline')) });
    const props = {
      open: true,
      activeId: 'c1',
      showMemory: true,
      onClose: jest.fn(),
      onOpenConversation: jest.fn(),
      onDeletedActive: jest.fn(),
    };
    const view = renderWithProviders(<AskHistorySheet {...props} />);
    fireEvent.press(screen.getByTestId('ask-duncit-history-tab-memory'));
    await act(async () => fireEvent.press(screen.getByLabelText('Forget this')));
    expect(screen.getByRole('alert')).toBeTruthy();
    view.rerender(<AskHistorySheet {...props} open={false} />);
    view.rerender(<AskHistorySheet {...props} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('has no memory tab without memory, and says when there is nothing or it failed', () => {
    history({ items: [], facts: [], hasMore: false, failed: true });
    sheet({ showMemory: false });
    expect(screen.queryByTestId('ask-duncit-history-tab-memory')).toBeNull();
    expect(screen.getByText('No conversations yet.')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('shows an empty memory in words', () => {
    history({ facts: [], loading: true, items: [] });
    sheet();
    expect(screen.queryByText('No conversations yet.')).toBeNull();
    fireEvent.press(screen.getByTestId('ask-duncit-history-tab-memory'));
    expect(screen.getByText(/^Nothing yet/)).toBeTruthy();
  });
});
