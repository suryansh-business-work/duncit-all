import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { DICTATION_KEYS, DICTATION_MODE_KEYS, listenForAiLimit } from '@duncit/utils';
import Composer from '../Composer';
import { fallbackT } from '../../../i18n/fallback';

vi.mock('../../../utils/imagekit', () => ({ useImagekitUpload: () => ({ upload: vi.fn().mockResolvedValue('https://ik/x.pdf'), uploading: false }) }));
vi.mock('../../../utils/uploadLimits', () => ({ useAttachmentGate: () => (file: File) => (file.size > 10 ? 'Too big' : null) }));

const dictation = (phase: 'IDLE' | 'LISTENING' | 'READING' = 'IDLE') => ({ phase, levels: [0, 0.5], start: vi.fn().mockResolvedValue(null), stop: vi.fn().mockResolvedValue('spoken words'), cancel: vi.fn() });
const props = () => ({
  streaming: false,
  sending: false,
  maxChars: 20,
  maxAttachments: 2,
  voiceEnabled: true,
  dictation: dictation(),
  onSend: vi.fn(),
  onStop: vi.fn(),
});
const input = () => screen.getByTestId('ask-duncit-input');
const type = (value: string) => fireEvent.change(input(), { target: { value } });

describe('Composer', () => {
  it('opens on one line: the hint is cut with an ellipsis, never wrapped', () => {
    render(<Composer {...props()} />);
    expect(input()).toHaveAttribute('placeholder', fallbackT('askDuncit.composer.placeholder'));
    expect(input()).toHaveStyle({ whiteSpace: 'nowrap', textOverflow: 'ellipsis' });
    type('hello');
    expect(input()).not.toHaveStyle({ whiteSpace: 'nowrap' });
  });

  it('keeps every control inside the one bar, and the mic alone on the right until there is something to send', () => {
    render(<Composer {...props()} />);
    const bar = screen.getByTestId('ask-duncit-bar');
    expect(bar).toContainElement(screen.getByRole('button', { name: fallbackT('askDuncit.composer.attach') }));
    expect(bar).toContainElement(screen.getByRole('button', { name: fallbackT('askDuncit.voice.start') }));
    expect(screen.queryByTestId('ask-duncit-send')).toBeNull();
    type('hi');
    expect(bar).toContainElement(screen.getByTestId('ask-duncit-send'));
  });

  it('keeps Send in view, off, when there is no mic to take its place', () => {
    render(<Composer {...props()} voiceEnabled={false} />);
    expect(screen.getByTestId('ask-duncit-send')).toBeDisabled();
  });

  it('sends on Enter, breaks a line on Shift+Enter, and empties itself', () => {
    const p = props();
    render(<Composer {...p} />);
    type('  find pods ');
    fireEvent.keyDown(input(), { key: 'Enter', shiftKey: true });
    expect(p.onSend).not.toHaveBeenCalled();
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(p.onSend).toHaveBeenCalledWith('find pods', []);
    expect(input()).toHaveValue('');
  });

  it('refuses a message that is too long or only spaces, and says why', () => {
    const p = props();
    render(<Composer {...p} />);
    type('   ');
    fireEvent.keyDown(input(), { key: 'Enter' });
    type('x'.repeat(21));
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(screen.getByText(fallbackT('askDuncit.composer.tooLong'))).toBeInTheDocument();
    expect(screen.getByTestId('ask-duncit-send')).toBeDisabled();
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('offers Stop instead of Send while an answer is being written', () => {
    const p = props();
    render(<Composer {...p} streaming />);
    type('more');
    expect(screen.queryByTestId('ask-duncit-send')).toBeNull();
    fireEvent.click(screen.getByTestId('ask-duncit-stop'));
    expect(p.onStop).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('starts listening from the mic, and says when it could not', async () => {
    const p = props();
    const { rerender } = render(<Composer {...p} />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.start') }));
    await waitFor(() => expect(p.dictation.start).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();
    const refused = { ...p, dictation: { ...dictation(), start: vi.fn().mockResolvedValue('PERMISSION') } };
    rerender(<Composer {...refused} />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.start') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(fallbackT('askDuncit.voice.error.PERMISSION'));
  });

  it('becomes a live wave while somebody speaks, and done puts the words after what is typed', async () => {
    const p = props();
    const { rerender } = render(<Composer {...p} />);
    type('find');
    const speaking = { ...p, dictation: dictation('LISTENING') };
    rerender(<Composer {...speaking} />);
    expect(screen.getByTestId('dictation-wave')).toBeInTheDocument();
    expect(input()).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.done') }));
    await waitFor(() => expect(input()).toHaveValue('find spoken words'));
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('puts the live words in the box at once on stop and reads the rest behind it, only the mic waiting', async () => {
    let finish: (words: string) => void = () => undefined;
    const stop = vi.fn(() => new Promise<string>((resolve) => (finish = resolve)));
    const p = { ...props(), dictation: { ...dictation('LISTENING'), heard: 'kal ke pod', stop } };
    const { rerender } = render(<Composer {...p} />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.done') }));
    await waitFor(() => expect(input()).toHaveValue('kal ke pod'));
    expect(stop).toHaveBeenCalledTimes(1);
    // Still reading: no bar, the box is usable, and only the mic waits.
    rerender(<Composer {...p} dictation={{ ...p.dictation, phase: 'READING', heard: '' }} />);
    expect(screen.queryByTestId('dictation-wave')).toBeNull();
    expect(input()).toBeVisible();
    expect(screen.getByTestId('ask-duncit-reading')).toHaveTextContent(fallbackT('askDuncit.voice.reading'));
    expect(screen.getByRole('button', { name: fallbackT('askDuncit.voice.start') })).toBeDisabled();
    expect(screen.getByTestId('ask-duncit-send')).toBeEnabled();
    finish('kal ke pods');
    // Untouched meanwhile: the better words replace the live ones.
    await waitFor(() => expect(input()).toHaveValue('kal ke pods'));
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('writes the words heard so far in the bar while somebody speaks', () => {
    render(<Composer {...props()} dictation={{ ...dictation('LISTENING'), heard: 'kal ke pods' }} />);
    expect(screen.getByTestId('dictation-heard')).toHaveTextContent('kal ke pods');
  });

  it('offers Live or Live + accuracy check from the arrow beside the mic', () => {
    const setMode = vi.fn();
    render(<Composer {...props()} dictation={{ ...dictation(), mode: 'LIVE', setMode, liveSupported: false }} />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT(DICTATION_MODE_KEYS.open) }));
    expect(screen.getByText(fallbackT(DICTATION_MODE_KEYS.unavailable))).toBeInTheDocument();
    const [live, accurate] = screen.getAllByRole('menuitemradio');
    expect(live).toHaveTextContent(fallbackT(DICTATION_MODE_KEYS.LIVE.label));
    expect(live).toHaveAttribute('aria-checked', 'true');
    expect(accurate).toHaveTextContent(fallbackT(DICTATION_MODE_KEYS.LIVE_ACCURATE.hint));
    fireEvent.click(accurate);
    expect(setMode).toHaveBeenCalledWith('LIVE_ACCURATE');
  });

  it('sends what was said at once, with what is typed', async () => {
    const p = { ...props(), dictation: dictation('LISTENING') };
    render(<Composer {...p} />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.sendNow') }));
    await waitFor(() => expect(p.onSend).toHaveBeenCalledWith('spoken words', []));
    expect(input()).toHaveValue('');
  });

  it('keeps what was said in the box while an answer is still coming, or when too long', async () => {
    const p = { ...props(), dictation: dictation('LISTENING') };
    const { rerender } = render(<Composer {...p} streaming />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.sendNow') }));
    await waitFor(() => expect(input()).toHaveValue('spoken words'));
    const long = { ...p, dictation: { ...dictation('LISTENING'), stop: vi.fn().mockResolvedValue('x'.repeat(21)) } };
    rerender(<Composer {...long} />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.sendNow') }));
    // What was already in the box comes first.
    await waitFor(() => expect(input()).toHaveValue(`spoken words ${'x'.repeat(21)}`));
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('throws the sound away on cancel, and says when nothing could be read', async () => {
    const p = { ...props(), dictation: { ...dictation('LISTENING'), stop: vi.fn().mockResolvedValue(null) } };
    render(<Composer {...p} />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.cancel') }));
    await waitFor(() => expect(p.dictation.cancel).toHaveBeenCalledTimes(1));
    expect(p.dictation.stop).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.done') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(fallbackT('askDuncit.voice.error.FAILED'));
  });

  it('shows the mic as off and says why when AI is switched off for the person', () => {
    const heard = vi.fn();
    const stop = listenForAiLimit(heard);
    const p = props();
    render(<Composer {...p} voiceOff />);
    const mic = screen.getByRole('button', { name: fallbackT('askDuncit.voice.start') });
    // Looks off, and can still be reached and pressed.
    expect(mic).toHaveAttribute('aria-disabled', 'true');
    expect(mic).toBeEnabled();
    fireEvent.click(mic);
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ reason: 'BLOCKED', scope: 'USER' }));
    expect(p.dictation.start).not.toHaveBeenCalled();
    stop();
  });

  it('sends a file on its own, and refuses one that is too big', async () => {
    const p = props();
    const { container } = render(<Composer {...p} />);
    const picker = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(picker, { target: { files: [new File(['x'.repeat(50)], 'big.pdf', { type: 'application/pdf' })] } });
    expect(await screen.findByText('Too big')).toBeInTheDocument();
    fireEvent.change(picker, { target: { files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] } });
    expect(await screen.findByText('a.pdf')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('ask-duncit-send'));
    expect(p.onSend).toHaveBeenCalledWith('', [expect.objectContaining({ kind: 'PDF', name: 'a.pdf' })]);
  });
});

describe('a message the server did not take', () => {
  const held = () => {
    let answer: (taken: boolean) => void = () => undefined;
    const sent = new Promise<boolean>((resolve) => {
      answer = resolve;
    });
    return { sent, answer };
  };

  it('goes back in the box with its file', async () => {
    const p = props();
    p.onSend.mockResolvedValue(false);
    const { container } = render(<Composer {...p} />);
    const picker = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(picker, { target: { files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] } });
    await screen.findByText('a.pdf');
    type('find pods');
    fireEvent.click(screen.getByTestId('ask-duncit-send'));
    await waitFor(() => expect(input()).toHaveValue('find pods'));
    expect(screen.getByText('a.pdf')).toBeInTheDocument();
  });

  it('leaves what was typed and attached since alone', async () => {
    const reply = held();
    const p = props();
    p.onSend.mockReturnValue(reply.sent);
    const { container } = render(<Composer {...p} />);
    const picker = container.querySelector('input[type="file"]') as HTMLInputElement;
    type('find pods');
    fireEvent.click(screen.getByTestId('ask-duncit-send'));
    type('clubs');
    fireEvent.change(picker, { target: { files: [new File(['x'], 'b.pdf', { type: 'application/pdf' })] } });
    await screen.findByText('b.pdf');
    await act(async () => {
      reply.answer(false);
      await reply.sent;
    });
    expect(input()).toHaveValue('clubs');
    expect(screen.getByText('b.pdf')).toBeInTheDocument();
  });

  it('keeps what was said when sending it failed', async () => {
    const p = props();
    p.onSend.mockResolvedValue(false);
    render(<Composer {...p} dictation={dictation('LISTENING')} />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT(DICTATION_KEYS.send) }));
    await waitFor(() => expect(p.onSend).toHaveBeenCalledWith('spoken words', []));
    await waitFor(() => expect(input()).toHaveValue('spoken words'));
  });
});
