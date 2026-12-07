/**
 * The row of controls around the composer box: attach, emoji, the text field
 * itself, the voice-note button, the dictation mic and the round send.
 */
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render as rtlRender, screen } from '@testing-library/react';
import { createRef, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MY_AI_SWITCHED_OFF } from '@duncit/user-context';

import type { ChatVoice } from '../src/chat-voice';
import ComposerRow from '../src/staff-chat/ComposerRow';

/** A dictation at rest, or in the phase a test asks for. */
const dictationIn = (phase: 'IDLE' | 'LISTENING' | 'READING' = 'IDLE'): ChatVoice => ({
  dictation: {
    phase,
    levels: [0, 0, 0],
    heard: '',
    mode: 'LIVE',
    setMode: vi.fn(),
    liveSupported: true,
    start: vi.fn(async () => null),
    stop: vi.fn(async () => null),
    cancel: vi.fn(async () => undefined),
  },
  end: vi.fn(),
  speaking: phase === 'LISTENING',
  reading: phase === 'READING',
});

const switchedOn = { request: { query: MY_AI_SWITCHED_OFF }, result: { data: { myAiSwitchedOff: false } }, maxUsageCount: Number.POSITIVE_INFINITY };
const render = (ui: ReactElement) => rtlRender(<MockedProvider mocks={[switchedOn]}>{ui}</MockedProvider>);

const baseProps = () => ({
  draft: '',
  sending: false,
  uploading: false,
  inputRef: createRef<HTMLTextAreaElement>(),
  dictation: dictationIn(),
  onDraft: vi.fn(),
  onKeyDown: vi.fn(),
  onBlur: vi.fn(),
  onSend: vi.fn(),
  onAttach: vi.fn(),
  onRecord: vi.fn(),
  onShareLocation: vi.fn(),
});

/** jsdom 30 will not match an astral character in an attribute selector, so
 * the label is compared rather than queried. */
const byAriaLabel = (label: string) =>
  ([...document.body.querySelectorAll('[aria-label]')].find(
    (node) => node.getAttribute('aria-label') === label
    // A miss answers null, the same as querySelector did.
  ) ?? null) as HTMLElement;

describe('ComposerRow', () => {
  it('attaches the chosen file and clears the input for the next pick', () => {
    const onAttach = vi.fn();
    const { container } = render(<ComposerRow {...baseProps()} onAttach={onAttach} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['x'], 'photo.png', { type: 'image/png' });

    fireEvent.change(input, { target: { files: [file] } });

    expect(onAttach).toHaveBeenCalledWith(file);
    expect(input.value).toBe('');
  });

  it('does nothing when the file picker is cancelled with nothing chosen', () => {
    const onAttach = vi.fn();
    const { container } = render(<ComposerRow {...baseProps()} onAttach={onAttach} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [] } });

    expect(onAttach).not.toHaveBeenCalled();
  });

  it('reports the caret position alongside a typed draft', () => {
    const onDraft = vi.fn();
    const { getByPlaceholderText } = render(<ComposerRow {...baseProps()} onDraft={onDraft} />);
    const textarea = getByPlaceholderText('Write a message') as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: 'Hi', selectionStart: 2 } });

    expect(onDraft).toHaveBeenCalledWith('Hi', 2);
  });

  it("falls back to the draft's own length when the engine reports no caret at all", () => {
    const onDraft = vi.fn();
    const { getByPlaceholderText } = render(<ComposerRow {...baseProps()} onDraft={onDraft} />);
    const textarea = getByPlaceholderText('Write a message') as HTMLTextAreaElement;
    Object.defineProperty(textarea, 'selectionStart', { value: null, configurable: true });

    fireEvent.change(textarea, { target: { value: 'Hi' } });

    expect(onDraft).toHaveBeenCalledWith('Hi', 2);
  });

  it('appends a picked emoji to the draft, placing the caret right after it', () => {
    const onDraft = vi.fn();
    const { getByLabelText } = render(<ComposerRow {...baseProps()} draft="Hi " onDraft={onDraft} />);

    fireEvent.click(getByLabelText('Insert emoji'));
    fireEvent.click(byAriaLabel('👍') as HTMLElement);

    expect(onDraft).toHaveBeenCalledWith('Hi 👍', 'Hi 👍'.length);
  });

  it('offers the voice note (its own waveform button, not the dictation mic) while nothing is typed', () => {
    const onRecord = vi.fn();
    const onSend = vi.fn();
    render(<ComposerRow {...baseProps()} onRecord={onRecord} onSend={onSend} />);

    fireEvent.click(screen.getByRole('button', { name: 'Record a voice note' }));

    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Speak your message' })).toBeEnabled();
    expect(screen.getByTestId('staff-chat-send')).toBeDisabled();
  });

  it('sends through the round send once there is text, and drops the voice-note button', () => {
    const onRecord = vi.fn();
    const onSend = vi.fn();
    render(<ComposerRow {...baseProps()} draft="Hello" onRecord={onRecord} onSend={onSend} />);

    expect(screen.queryByRole('button', { name: 'Record a voice note' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('staff-chat-send'));

    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onRecord).not.toHaveBeenCalled();
  });

  it('shows a spinner in the send circle while the message goes out, and blocks a second send', () => {
    const onSend = vi.fn();
    render(<ComposerRow {...baseProps()} draft="Hello" sending onSend={onSend} />);
    const send = screen.getByTestId('staff-chat-send');

    expect(send).toHaveAttribute('aria-busy', 'true');
    expect(send).toBeDisabled();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('keeps the box (hidden, not removed) and blocks the voice note and send while dictating', () => {
    render(<ComposerRow {...baseProps()} draft="Hello" dictation={dictationIn('LISTENING')} />);

    const box = screen.getByPlaceholderText('Write a message');
    expect(box).toHaveValue('Hello');
    expect(box).not.toBeVisible();
    expect(screen.getByTestId('staff-chat-send')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Speak your message' })).toBeDisabled();
  });

  it('will not start a voice note while the dictated words are still being read', () => {
    render(<ComposerRow {...baseProps()} dictation={dictationIn('READING')} />);

    expect(screen.getByRole('button', { name: 'Record a voice note' })).toBeDisabled();
    expect(screen.getByPlaceholderText('Write a message')).toBeVisible();
  });
});
