import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { listenForAiLimit } from '@duncit/utils';
import Composer from '../Composer';
import { fallbackT } from '../../../i18n/fallback';

vi.mock('../../../utils/imagekit', () => ({ useImagekitUpload: () => ({ upload: vi.fn().mockResolvedValue('https://ik/x.pdf'), uploading: false }) }));
vi.mock('../../../utils/uploadLimits', () => ({ useAttachmentGate: () => (file: File) => (file.size > 10 ? 'Too big' : null) }));

const props = () => ({
  streaming: false,
  sending: false,
  maxChars: 20,
  maxAttachments: 2,
  voiceEnabled: true,
  recording: false,
  transcribing: false,
  onSend: vi.fn(),
  onStop: vi.fn(),
  onRecordStart: vi.fn().mockResolvedValue(null),
  onRecordStop: vi.fn().mockResolvedValue('spoken words'),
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

  it('adds what was dictated after what is typed', async () => {
    const p = props();
    render(<Composer {...p} recording />);
    type('find');
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.stop') }));
    await waitFor(() => expect(input()).toHaveValue('find spoken words'));
  });

  it('shows the mic as off and says why when AI is switched off for the person', () => {
    const heard = vi.fn();
    const stop = listenForAiLimit(heard);
    const p = props();
    const { rerender } = render(<Composer {...p} voiceOff />);
    const mic = screen.getByRole('button', { name: fallbackT('askDuncit.voice.start') });
    // Looks off, and can still be reached and pressed.
    expect(mic).toHaveAttribute('aria-disabled', 'true');
    expect(mic).toBeEnabled();
    fireEvent.click(mic);
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ reason: 'BLOCKED', scope: 'USER' }));
    expect(p.onRecordStart).not.toHaveBeenCalled();
    // A recording already running can still be stopped.
    rerender(<Composer {...p} voiceOff recording />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.stop') }));
    expect(p.onRecordStop).toHaveBeenCalledTimes(1);
    stop();
  });

  it('says when the mic could not start', async () => {
    const p = { ...props(), onRecordStart: vi.fn().mockResolvedValue('PERMISSION') };
    render(<Composer {...p} />);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('askDuncit.voice.start') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(fallbackT('askDuncit.voice.error.PERMISSION'));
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
