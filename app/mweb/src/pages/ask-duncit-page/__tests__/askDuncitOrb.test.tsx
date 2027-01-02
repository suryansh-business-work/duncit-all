import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';

import AskOrb from '../AskOrb';
import AssistantAvatar from '../AssistantAvatar';
import MessageBubble from '../MessageBubble';
import { buildTheme } from '../../../theme';
import type { Message } from '../queries';

const frameIn = (testId: string) => screen.getByTestId(testId).querySelector('iframe') as HTMLIFrameElement;

const message = (over: Partial<Message> = {}): Message => ({
  id: 'm1',
  role: 'assistant',
  content: '',
  status: 'STREAMING',
  attachments: [],
  tool_calls: [],
  actions: [],
  created_at: '2027-01-01T10:00:00.000Z',
  ...over,
});

const bubble = (over: Partial<Message>, speaking = false) => (
  <MessageBubble message={message(over)} canRollback voice speaking={speaking} onDecide={vi.fn()} onRollback={vi.fn()} onRate={vi.fn()} onSpeak={vi.fn()} />
);

describe('the living orb', () => {
  it('draws the shared page in a sandboxed frame, in the theme colours', () => {
    const theme = buildTheme('light');
    render(
      <ThemeProvider theme={theme}>
        <AskOrb />
      </ThemeProvider>
    );
    const frame = frameIn('ask-duncit-orb');
    expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
    expect(frame).toHaveAttribute('tabindex', '-1');
    const brandRed = [1, 3, 5].map((at) => Number.parseInt(theme.palette.brand.main.slice(at, at + 2), 16) / 255);
    expect(frame.srcdoc).toContain(JSON.stringify(brandRed));
    expect(screen.getByTestId('ask-duncit-orb')).toHaveAttribute('aria-hidden', 'true');
  });

  it('tells the loaded frame each new state without reloading it', () => {
    const { rerender } = render(<AskOrb state="idle" />);
    const frame = frameIn('ask-duncit-orb');
    const post = vi.spyOn(frame.contentWindow as Window, 'postMessage');
    const page = frame.srcdoc;
    rerender(<AskOrb state="listen" />);
    expect(post).toHaveBeenLastCalledWith({ askOrb: 'listen' }, '*');
    fireEvent.load(frame);
    expect(post).toHaveBeenCalledTimes(2);
    expect(frame.srcdoc).toBe(page);
  });

  it('keeps a still mark beside an answer at rest', () => {
    render(<AssistantAvatar />);
    expect(screen.queryByTestId('ask-duncit-avatar-orb')).not.toBeInTheDocument();
    expect(screen.getByTestId('AutoAwesomeIcon')).toBeInTheDocument();
  });

  it('follows the answer: thinking, writing, read aloud, then still', () => {
    const state = () => screen.getByTestId('ask-duncit-avatar-orb').getAttribute('data-orb-state');
    const { rerender } = render(bubble({}));
    expect(state()).toBe('think');
    rerender(bubble({ content: 'Hello' }));
    expect(state()).toBe('write');
    rerender(bubble({ content: 'Hello', tool_calls: [{ name: 'find_pods', title: 'Find pods', status: 'RUNNING' }] as Message['tool_calls'] }));
    expect(state()).toBe('think');
    rerender(bubble({ content: 'Hello', status: 'COMPLETE' }, true));
    expect(state()).toBe('listen');
    rerender(bubble({ content: 'Hello', status: 'COMPLETE' }));
    expect(screen.queryByTestId('ask-duncit-avatar-orb')).not.toBeInTheDocument();
  });
});
