import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

import ActionCard from '../ActionCard';
import AnswerActions from '../AnswerActions';
import MarkdownView from '../MarkdownView';
import MessageBubble from '../MessageBubble';
import { fallbackT } from '../../../i18n/fallback';
import type { Action, Message } from '../queries';

const action = (over: Partial<Action> = {}): Action => ({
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

const message = (over: Partial<Message> = {}): Message => ({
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

const handlers = () => ({ onDecide: vi.fn(), onRollback: vi.fn(), onRate: vi.fn(), onSpeak: vi.fn() });

describe('ActionCard', () => {
  it('approves or rejects a pending change, and shows what will run', () => {
    const onDecide = vi.fn();
    render(<ActionCard action={action()} canRollback onDecide={onDecide} onRollback={vi.fn()} />);
    expect(screen.getByText(fallbackT('askDuncit.action.changes'))).toBeInTheDocument();
    expect(screen.getByText('Pod id')).toBeInTheDocument();
    expect(screen.getByText('p1')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('ask-duncit-approve'));
    fireEvent.click(screen.getByTestId('ask-duncit-reject'));
    expect(onDecide.mock.calls).toEqual([
      ['a1', true],
      ['a1', false],
    ]);
  });

  it('offers no decision on an expired or executed change, and undo only when it is possible', () => {
    const onRollback = vi.fn();
    const { rerender } = render(<ActionCard action={action({ expires_at: new Date(Date.now() - 1).toISOString() })} canRollback onDecide={vi.fn()} onRollback={onRollback} />);
    expect(screen.queryByTestId('ask-duncit-approve')).not.toBeInTheDocument();
    rerender(<ActionCard action={action({ status: 'EXECUTED', can_rollback: true })} canRollback onDecide={vi.fn()} onRollback={onRollback} />);
    fireEvent.click(screen.getByTestId('ask-duncit-undo'));
    expect(onRollback).toHaveBeenCalledWith('a1');
    rerender(<ActionCard action={action({ status: 'EXECUTED', can_rollback: true })} canRollback={false} onDecide={vi.fn()} onRollback={onRollback} />);
    expect(screen.queryByTestId('ask-duncit-undo')).not.toBeInTheDocument();
  });

  it('shows a profile change as the fields it changes, in words, never as JSON', () => {
    const preview = '{"input":{"first_name":"Suryansh","last_name":"Sri","is_pet_owner":true,"bio":null}}';
    render(<ActionCard action={action({ args_preview: preview })} canRollback onDecide={vi.fn()} onRollback={vi.fn()} />);
    const changes = screen.getByTestId('ask-duncit-action-changes');
    expect(changes).toHaveTextContent('First nameSuryansh');
    expect(changes).toHaveTextContent('Last nameSri');
    expect(changes).toHaveTextContent(`Is pet owner${fallbackT('askDuncit.action.yes')}`);
    expect(changes).toHaveTextContent(`Bio${fallbackT('askDuncit.action.cleared')}`);
    expect(screen.queryByText(/first_name/)).not.toBeInTheDocument();
  });

  it('shows a preview it cannot read as it came, and nothing for a change with no values', () => {
    const { rerender } = render(<ActionCard action={action({ args_preview: '{"input":{"bio":"cut…' })} canRollback onDecide={vi.fn()} onRollback={vi.fn()} />);
    expect(screen.getByText('{"input":{"bio":"cut…')).toBeInTheDocument();
    rerender(<ActionCard action={action({ args_preview: '{}' })} canRollback onDecide={vi.fn()} onRollback={vi.fn()} />);
    expect(screen.queryByText(fallbackT('askDuncit.action.changes'))).not.toBeInTheDocument();
    expect(screen.queryByText('{}')).not.toBeInTheDocument();
  });

  it('shows why a change failed', () => {
    render(<ActionCard action={action({ status: 'FAILED', error_message: 'Change your phone number from Contact details.' })} canRollback onDecide={vi.fn()} onRollback={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Change your phone number from Contact details.');
    // Nothing is waiting for approval any more, so the card stops promising it.
    expect(screen.queryByText(fallbackT('askDuncit.action.hint'))).not.toBeInTheDocument();
  });

  it('warns that a destructive change removes or cancels something', () => {
    render(<ActionCard action={action({ risk: 'DESTRUCTIVE' })} canRollback onDecide={vi.fn()} onRollback={vi.fn()} />);
    expect(screen.getByText(fallbackT('askDuncit.action.destructiveHint'))).toBeInTheDocument();
  });
});

describe('MarkdownView', () => {
  it('renders emphasis and lists, keeps a safe link and never renders HTML', () => {
    const { container } = render(<MarkdownView text={'**Bold** <img src=x onerror=alert(1)>\n\n- one\n- [two](https://duncit.com)'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('Bold')).toHaveStyle({ fontWeight: '700' });
    expect(screen.getByRole('link', { name: 'two' })).toHaveAttribute('href', 'https://duncit.com');
    expect(container.querySelectorAll('li')).toHaveLength(2);
  });
});

describe('links in an answer', () => {
  const open = (text: string) => render(<MemoryRouter><MarkdownView text={text} /></MemoryRouter>);

  it('to the app’s own page open here, not in a new tab', () => {
    open(`[Open the pod](${globalThis.location.origin}/club/a/pod/b)`);
    const link = screen.getByRole('link', { name: 'Open the pod' });
    expect(link).toHaveAttribute('href', '/club/a/pod/b');
    expect(link).not.toHaveAttribute('target');
  });

  it('to another site open in a new tab', () => {
    open('[Elsewhere](https://example.org/x)');
    expect(screen.getByRole('link', { name: 'Elsewhere' })).toHaveAttribute('target', '_blank');
  });
});

describe('AnswerActions', () => {
  const writeText = vi.fn();
  beforeEach(() => {
    writeText.mockReset();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  });
  const show = (over: Partial<Message> = {}) => render(<AnswerActions message={message(over)} voice={false} speaking={false} onRate={vi.fn()} onSpeak={vi.fn()} />);

  it('copies the answer as plain words and says so', async () => {
    writeText.mockResolvedValue(undefined);
    show();
    fireEvent.click(screen.getByTestId('ask-duncit-copy'));
    await waitFor(() => expect(screen.getByTestId('ask-duncit-copy')).toHaveAttribute('aria-label', fallbackT('askDuncit.copied')));
    expect(writeText).toHaveBeenCalledWith('Hello there');
  });

  it('says when it could not copy', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    show();
    fireEvent.click(screen.getByTestId('ask-duncit-copy'));
    expect(await screen.findByRole('alert')).toHaveTextContent(fallbackT('askDuncit.copyFailed'));
  });

  it('warns about an answer the check was not sure of', () => {
    show({ low_confidence: true });
    expect(screen.getByText(fallbackT('askDuncit.lowConfidence'))).toBeInTheDocument();
  });
});

describe('while an answer is being written', () => {
  const stream = (over: Partial<Message>) => render(<MessageBubble message={message({ status: 'STREAMING', content: '', ...over })} canRollback voice={false} speaking={false} {...handlers()} />);

  it('says which tool is running, in words', () => {
    stream({ tool_calls: [{ name: 'find_pods', title: 'Find pods', status: 'RUNNING' }] });
    expect(screen.getByText('Find pods…')).toBeInTheDocument();
  });

  it('says it is thinking, never the name of its own plumbing', () => {
    stream({ tool_calls: [{ name: 'call_tool', title: 'call_tool', status: 'RUNNING' }] });
    expect(screen.getByText(fallbackT('askDuncit.thinking'))).toBeInTheDocument();
    expect(screen.queryByText(/call_tool/)).toBeNull();
  });

  it('shows typing dots that screen readers skip, three of them, and none once the answer is done', () => {
    const { rerender } = stream({});
    const dots = screen.getByTestId('ask-duncit-typing');
    expect(dots).toHaveAttribute('aria-hidden', 'true');
    expect(dots.children).toHaveLength(3);
    rerender(<MessageBubble message={message()} canRollback voice={false} speaking={false} {...handlers()} />);
    expect(screen.queryByTestId('ask-duncit-typing')).not.toBeInTheDocument();
  });

  it('keeps the text so far above the tool it is running', () => {
    stream({ content: 'Let me look.', tool_calls: [{ name: 'find_pods', title: 'Find pods', status: 'RUNNING' }] });
    expect(screen.getByText('Let me look.')).toBeInTheDocument();
    expect(screen.getByText('Find pods…')).toBeInTheDocument();
  });

  it('lists what it did once it is done', () => {
    render(<MessageBubble message={message({ tool_calls: [{ name: 'find_tools', title: 'find_tools', status: 'OK' }, { name: 'find_pods', title: 'Find pods', status: 'OK' }] })} canRollback voice={false} speaking={false} {...handlers()} />);
    expect(screen.getByText(`Find pods · ${fallbackT('askDuncit.toolStatus.OK')}`)).toBeInTheDocument();
    expect(screen.queryByText(/find_tools/)).toBeNull();
  });
});

describe('MessageBubble', () => {
  it('shows the localized reason when the message was blocked, with no feedback buttons', () => {
    const h = handlers();
    render(<MessageBubble message={message({ content: '', error_code: 'INJECTION_BLOCKED' })} canRollback voice={false} speaking={false} {...h} />);
    expect(screen.getByRole('alert')).toHaveTextContent(fallbackT('askDuncit.errors.INJECTION_BLOCKED'));
    expect(screen.queryByLabelText(fallbackT('askDuncit.feedback.up'))).not.toBeInTheDocument();
  });

  it('rates a finished answer and reads it aloud when voice is on', () => {
    const h = handlers();
    render(<MessageBubble message={message()} canRollback voice speaking={false} {...h} />);
    fireEvent.click(screen.getByLabelText(fallbackT('askDuncit.feedback.down')));
    fireEvent.click(screen.getByLabelText(fallbackT('askDuncit.voice.readAloud')));
    expect(h.onRate).toHaveBeenCalledWith('m1', 'DOWN');
    expect(h.onSpeak).toHaveBeenCalledWith('m1', 'Hello **there**');
  });

  it('shows a thinking line while streaming with no text yet, and hides internal tool lookups', () => {
    const h = handlers();
    render(
      <MessageBubble
        message={message({ content: '', status: 'STREAMING', tool_calls: [{ name: 'find_tools', title: 'find_tools', status: 'OK' }, { name: 'pods_my_pods', title: 'My pods', status: 'OK' }] })}
        canRollback
        voice={false}
        speaking={false}
        {...h}
      />
    );
    expect(screen.getByText(fallbackT('askDuncit.thinking'))).toBeInTheDocument();
    expect(screen.getByText(/My pods/)).toBeInTheDocument();
    expect(screen.queryByText(/find_tools/)).not.toBeInTheDocument();
  });
});

describe('the steps under an answer', () => {
  const call = (name: string, status: string) => ({ name, title: name, status });

  it('says how each one ended', () => {
    const calls = [call('Find pods', 'OK'), call('Follow pod', 'AWAITING_APPROVAL'), call('Read wallet', 'DENIED')] as Message['tool_calls'];
    render(<MessageBubble message={message({ tool_calls: calls })} canRollback={false} voice={false} speaking={false} {...handlers()} />);
    const answer = screen.getByTestId('ask-duncit-answer');
    expect(answer).toHaveTextContent(`Find pods · ${fallbackT('askDuncit.toolStatus.OK')}`);
    expect(answer).toHaveTextContent(`Follow pod · ${fallbackT('askDuncit.toolStatus.AWAITING_APPROVAL')}`);
    expect(answer).toHaveTextContent(`Read wallet · ${fallbackT('askDuncit.toolStatus.DENIED')}`);
    expect(answer.querySelectorAll('li svg')).toHaveLength(3);
  });

  it('keeps the answer’s actions inside its card', () => {
    render(<MessageBubble message={message()} canRollback={false} voice={false} speaking={false} {...handlers()} />);
    expect(screen.getByTestId('ask-duncit-answer')).toContainElement(screen.getByTestId('ask-duncit-copy'));
  });
});

describe('a message that is only a file, or an answer that broke off', () => {
  const file = { url: 'https://ik.test/a.pdf', kind: 'PDF', name: 'a.pdf' };

  it('shows the file with no words above it', () => {
    render(<MessageBubble message={message({ role: 'user', content: '', attachments: [file] })} canRollback={false} voice={false} speaking={false} {...handlers()} />);
    expect(screen.getByText('a.pdf')).toBeInTheDocument();
  });

  it('says what went wrong under the words that did arrive', () => {
    render(<MessageBubble message={message({ status: 'FAILED', content: 'Half an answer', error_code: 'NETWORK' })} canRollback={false} voice={false} speaking={false} {...handlers()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(fallbackT('askDuncit.errors.NETWORK'));
    expect(screen.getByTestId('ask-duncit-answer')).toHaveTextContent('Half an answer');
  });
});
