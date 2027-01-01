import { Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { AskDuncitActionView, AskDuncitMessageView } from '@duncit/utils';

import { AskActionCard } from '@/components/ask-duncit/AskActionCard';
import { AskAnswerActions } from '@/components/ask-duncit/AskAnswerActions';
import { AskMarkdown } from '@/components/ask-duncit/AskMarkdown';
import { AskMessageBubble } from '@/components/ask-duncit/AskMessageBubble';
import { navigationRef } from '@/navigation/navigationRef';
import { POD_WEB_BASE } from '@/utils/pod-format';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

/** The native twins of mWeb's ActionCard / MarkdownView / MessageBubble tests. */

const action = (over: Partial<AskDuncitActionView> = {}): AskDuncitActionView => ({
  id: 'a1',
  tool: 'pods_follow_pod',
  tool_title: 'Follow pod',
  risk: 'WRITE',
  args_preview: '{"pod_id":"p1"}',
  status: 'PENDING',
  error_message: '',
  can_rollback: false,
  expires_at: new Date(Date.now() + 60_000).toISOString(),
  ...over,
});

const message = (over: Partial<AskDuncitMessageView> = {}): AskDuncitMessageView => ({
  id: 'm1',
  role: 'assistant',
  content: 'Hello **there**',
  status: 'COMPLETE',
  attachments: [],
  tool_calls: [],
  actions: [],
  created_at: '2026-11-22T10:00:00.000Z',
  ...over,
});

const handlers = () => ({
  onDecide: jest.fn(),
  onRollback: jest.fn(),
  onRate: jest.fn(),
  onSpeak: jest.fn(),
});

describe('AskActionCard', () => {
  it('approves or rejects a pending change', () => {
    const onDecide = jest.fn();
    renderWithProviders(
      <AskActionCard action={action()} canRollback onDecide={onDecide} onRollback={jest.fn()} />,
    );
    fireEvent.press(screen.getByTestId('ask-duncit-approve'));
    fireEvent.press(screen.getByTestId('ask-duncit-reject'));
    expect(onDecide.mock.calls).toEqual([
      ['a1', true],
      ['a1', false],
    ]);
  });

  it('offers undo only for an executed change that can be undone, and no decision once expired', () => {
    const onRollback = jest.fn();
    const expired = renderWithProviders(
      <AskActionCard
        action={action({ expires_at: new Date(Date.now() - 1).toISOString() })}
        canRollback
        onDecide={jest.fn()}
        onRollback={onRollback}
      />,
    );
    expect(screen.queryByTestId('ask-duncit-approve')).toBeNull();
    expired.unmount();
    renderWithProviders(
      <AskActionCard
        action={action({ status: 'EXECUTED', can_rollback: true })}
        canRollback
        onDecide={jest.fn()}
        onRollback={onRollback}
      />,
    );
    fireEvent.press(screen.getByTestId('ask-duncit-undo'));
    expect(onRollback).toHaveBeenCalledWith('a1');
  });
  it('shows what will change as rows in words, never as JSON', () => {
    renderWithProviders(
      <AskActionCard action={action()} canRollback onDecide={jest.fn()} onRollback={jest.fn()} />,
    );
    expect(screen.getByText('What will change')).toBeOnTheScreen();
    expect(screen.getByText('Pod id')).toBeOnTheScreen();
    expect(screen.getByText('p1')).toBeOnTheScreen();
    expect(screen.queryByText(/pod_id/)).toBeNull();
  });

  it('shows a profile change field by field, with yes, no and cleared in words', () => {
    const preview =
      '{"input":{"first_name":"Suryansh","is_pet_owner":true,"is_smoker":false,"bio":null}}';
    renderWithProviders(
      <AskActionCard
        action={action({ args_preview: preview })}
        canRollback
        onDecide={jest.fn()}
        onRollback={jest.fn()}
      />,
    );
    const changes = screen.getByTestId('ask-duncit-action-changes');
    expect(changes).toHaveTextContent(/First names*Suryansh/);
    expect(changes).toHaveTextContent(/Is pet owners*Yes/);
    expect(changes).toHaveTextContent(/Is smokers*No/);
    expect(changes).toHaveTextContent(/Bios*Cleared/);
  });

  it('shows a preview it cannot read as it came, and nothing for a change with no values', () => {
    const cut = renderWithProviders(
      <AskActionCard
        action={action({ args_preview: '{"input":{"bio":"cut…' })}
        canRollback
        onDecide={jest.fn()}
        onRollback={jest.fn()}
      />,
    );
    expect(screen.getByText('{"input":{"bio":"cut…')).toBeOnTheScreen();
    cut.unmount();
    renderWithProviders(
      <AskActionCard
        action={action({ args_preview: '{}' })}
        canRollback
        onDecide={jest.fn()}
        onRollback={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('ask-duncit-action-changes')).toBeNull();
    expect(screen.queryByText('{}')).toBeNull();
  });

  it('shows why a change failed', () => {
    renderWithProviders(
      <AskActionCard
        action={action({
          status: 'FAILED',
          error_message: 'Change your phone number from Contact details.',
        })}
        canRollback
        onDecide={jest.fn()}
        onRollback={jest.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Change your phone number from Contact details.',
    );
    // Nothing is waiting for approval any more, so the card stops promising it.
    expect(screen.queryByText(/until you approve/)).toBeNull();
  });
});

describe('AskMarkdown', () => {
  it('renders list items and opens only http(s) links', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(
      <AskMarkdown
        text={'- one\n- [Help](https://duncit.com/help)\n\n[bad](javascript:alert(1))'}
      />,
    );
    expect(screen.getByText('one')).toBeOnTheScreen();
    fireEvent.press(screen.getByText('Help'));
    expect(open).toHaveBeenCalledWith('https://duncit.com/help');
    expect(screen.getByText(/\[bad\]\(javascript:alert\(1\)/)).toBeOnTheScreen();
    open.mockRestore();
  });
});

describe('AskMessageBubble', () => {
  it('shows the localized reason for a blocked message, with no rating buttons', () => {
    renderWithProviders(
      <AskMessageBubble
        message={message({ content: '', error_code: 'INJECTION_BLOCKED' })}
        canRollback
        voice={false}
        speaking={false}
        {...handlers()}
      />,
    );
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Helpful')).toBeNull();
  });

  it('rates a finished answer and reads it aloud when voice is on', () => {
    const h = handlers();
    renderWithProviders(
      <AskMessageBubble message={message()} canRollback voice speaking={false} {...h} />,
    );
    fireEvent.press(screen.getByLabelText('Not helpful'));
    fireEvent.press(screen.getByLabelText('Read aloud'));
    expect(h.onRate).toHaveBeenCalledWith('m1', 'DOWN');
    expect(h.onSpeak).toHaveBeenCalledWith('m1', 'Hello **there**');
  });

  it('hides the internal tool lookups and shows the real tool with its status', () => {
    renderWithProviders(
      <AskMessageBubble
        message={message({
          tool_calls: [
            { name: 'find_tools', title: 'find_tools', status: 'OK' },
            { name: 'pods_my_pods', title: 'My pods', status: 'OK' },
          ],
        })}
        canRollback
        voice={false}
        speaking={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText(/My pods/)).toBeOnTheScreen();
    expect(screen.queryByText(/find_tools/)).toBeNull();
  });
});

describe('links in an answer', () => {
  it('to the app’s own page open that screen, never the browser', () => {
    const navigate = jest.spyOn(navigationRef, 'navigate').mockImplementation(() => undefined);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<AskMarkdown text={`[Open the pod](${POD_WEB_BASE}/club/a/pod/b)`} />);
    fireEvent.press(screen.getByText('Open the pod'));
    expect(navigate).toHaveBeenCalledWith('PodDetails', { clubSlug: 'a', podSlug: 'b' });
    expect(openURL).not.toHaveBeenCalled();
    navigate.mockRestore();
    openURL.mockRestore();
  });

  it('to another site open outside the app', () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<AskMarkdown text="[Elsewhere](https://example.org/x)" />);
    fireEvent.press(screen.getByText('Elsewhere'));
    expect(openURL).toHaveBeenCalledWith('https://example.org/x');
    openURL.mockRestore();
  });
});

describe('AskAnswerActions', () => {
  const setString = jest.mocked(Clipboard.setStringAsync);
  const show = (over: Partial<AskDuncitMessageView> = {}) =>
    renderWithProviders(
      <AskAnswerActions
        message={message(over)}
        voice={false}
        speaking={false}
        onRate={jest.fn()}
        onSpeak={jest.fn()}
      />,
    );

  it('copies the answer as plain words and says so', async () => {
    setString.mockResolvedValue(true);
    show();
    await act(async () => fireEvent.press(screen.getByTestId('ask-duncit-copy')));
    expect(setString).toHaveBeenCalledWith('Hello there');
    expect(screen.getByLabelText('Answer copied')).toBeTruthy();
  });

  it('says when it could not copy', async () => {
    setString.mockRejectedValue(new Error('denied'));
    show();
    await act(async () => fireEvent.press(screen.getByTestId('ask-duncit-copy')));
    expect(screen.getByText('Could not copy the answer.')).toBeTruthy();
  });
});

describe('while an answer is being written', () => {
  const stream = (over: Partial<AskDuncitMessageView>) =>
    renderWithProviders(
      <AskMessageBubble
        message={message({ status: 'STREAMING', content: '', ...over })}
        canRollback
        voice={false}
        speaking={false}
        {...handlers()}
      />,
    );

  it('says which tool is running, in words', () => {
    stream({ tool_calls: [{ name: 'find_pods', title: 'Find pods', status: 'RUNNING' }] });
    expect(screen.getByText('Find pods…')).toBeTruthy();
  });

  it('says it is thinking, never the name of its own plumbing', () => {
    stream({ tool_calls: [{ name: 'call_tool', title: 'call_tool', status: 'RUNNING' }] });
    expect(screen.getByText('Thinking…')).toBeTruthy();
    expect(screen.queryByText(/call_tool/)).toBeNull();
  });
  it('shows three typing dots screen readers skip, and none once the answer is done', () => {
    const view = stream({});
    expect(
      screen.getByTestId('ask-duncit-typing', { includeHiddenElements: true }).props['aria-hidden'],
    ).toBe(true);
    expect(
      screen.getByTestId('ask-duncit-typing', { includeHiddenElements: true }).children,
    ).toHaveLength(3);
    view.rerender(
      <AskMessageBubble
        message={message()}
        canRollback
        voice={false}
        speaking={false}
        {...handlers()}
      />,
    );
    expect(screen.queryByTestId('ask-duncit-typing', { includeHiddenElements: true })).toBeNull();
  });
});
