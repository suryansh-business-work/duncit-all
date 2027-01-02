import { useState } from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { DictationPhase } from '@duncit/utils';

import { AskComposer } from '@/components/ask-duncit/AskComposer';
import { AskHeader } from '@/components/ask-duncit/AskHeader';
import { AskEmptyState, AskSuggestionBubbles } from '@/components/ask-duncit/AskSuggestions';
import { useAskAttachments } from '@/components/ask-duncit/useAskAttachments';
import { useAiLimitStore } from '@/stores/ai-limit.store';
import { renderWithProviders } from '@/utils/test-utils';

/** The native twins of mWeb's Composer, header and suggestion tests. */

jest.mock('@/components/ask-duncit/useAskAttachments', () => ({ useAskAttachments: jest.fn() }));
const mockGoBack = jest.fn();
jest.mock('@/hooks/useGoBack', () => ({ useGoBack: () => mockGoBack }));

const attachments = (items: unknown[] = []) => ({
  items,
  uploading: false,
  pick: jest.fn().mockResolvedValue(undefined),
  remove: jest.fn(),
  clear: jest.fn(),
  restore: jest.fn(),
});

const dictation = (phase: DictationPhase = 'IDLE') => ({
  phase,
  levels: [0, 0.5],
  start: jest.fn().mockResolvedValue(null),
  stop: jest.fn().mockResolvedValue('spoken words'),
  cancel: jest.fn(),
});
const props = () => ({
  streaming: false,
  sending: false,
  maxChars: 20,
  maxAttachments: 2,
  voiceEnabled: true,
  dictation: dictation(),
  onSend: jest.fn(),
  onStop: jest.fn(),
});
const input = () => screen.getByTestId('ask-duncit-input');
const type = (value: string) => fireEvent.changeText(input(), value);

/**
 * The composer with a recorder that listens when told and, like the real one,
 * reads the words behind the box on stop (READING) and is idle once read.
 * With `hold`, the read ends only when the test calls `finish`.
 */
function speaking({
  streaming = false,
  words = 'spoken words',
  heard,
  hold = false,
}: { streaming?: boolean; words?: string; heard?: string; hold?: boolean } = {}) {
  const p = props();
  const read = jest.fn();
  let listen = () => undefined as void;
  let finish = () => undefined as void;
  const done = hold ? new Promise<void>((resolve) => (finish = resolve)) : Promise.resolve();
  function Harness() {
    const [phase, setPhase] = useState<DictationPhase>('IDLE');
    listen = () => setPhase('LISTENING');
    const stop = async () => {
      read();
      setPhase('READING');
      await done;
      setPhase('IDLE');
      return words;
    };
    const cancel = () => setPhase('IDLE');
    return (
      <AskComposer
        {...p}
        streaming={streaming}
        dictation={{ ...p.dictation, phase, stop, cancel, heard }}
      />
    );
  }
  renderWithProviders(<Harness />);
  return { p, read, listen: () => listen(), finish: () => finish() };
}

beforeEach(() =>
  jest
    .mocked(useAskAttachments)
    .mockReturnValue(attachments() as unknown as ReturnType<typeof useAskAttachments>),
);

describe('AskComposer', () => {
  it('shows the mic as off and says why when AI is switched off for the member', () => {
    useAiLimitStore.setState({ notice: null });
    const p = props();
    renderWithProviders(<AskComposer {...p} voiceOff />);
    const mic = screen.getByLabelText('Speak your message');
    expect(mic.props['aria-disabled'] ?? mic.props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(mic);
    expect(useAiLimitStore.getState().notice).toMatchObject({ reason: 'BLOCKED', scope: 'USER' });
    expect(p.dictation.start).not.toHaveBeenCalled();
    useAiLimitStore.setState({ notice: null });
  });

  it('opens on one line: the hint is one line with an ellipsis, and goes once typed over', () => {
    renderWithProviders(<AskComposer {...props()} />);
    const hint = screen.getByTestId('ask-duncit-placeholder', { includeHiddenElements: true });
    expect(hint).toHaveTextContent('Ask Duncit anything…');
    expect(hint.props.numberOfLines).toBe(1);
    expect(input().props.placeholder).toBeUndefined();
    type('hello');
    expect(
      screen.queryByTestId('ask-duncit-placeholder', { includeHiddenElements: true }),
    ).toBeNull();
  });

  it('shows the mic alone until there is something to send', () => {
    renderWithProviders(<AskComposer {...props()} />);
    expect(screen.getByLabelText('Speak your message')).toBeTruthy();
    expect(screen.queryByTestId('ask-duncit-send')).toBeNull();
    type('hi');
    expect(screen.getByTestId('ask-duncit-send')).toBeTruthy();
  });

  it('keeps Send in view, off, when there is no mic to take its place', () => {
    const p = props();
    renderWithProviders(<AskComposer {...p} voiceEnabled={false} />);
    fireEvent.press(screen.getByTestId('ask-duncit-send'));
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('sends the trimmed text and empties itself', () => {
    const p = props();
    renderWithProviders(<AskComposer {...p} />);
    type('  find pods ');
    fireEvent.press(screen.getByTestId('ask-duncit-send'));
    expect(p.onSend).toHaveBeenCalledWith('find pods', []);
    expect(input().props.value).toBe('');
  });

  it('refuses a message that is too long and says why', () => {
    const p = props();
    renderWithProviders(<AskComposer {...p} />);
    type('x'.repeat(21));
    fireEvent.press(screen.getByTestId('ask-duncit-send'));
    expect(screen.getByText('This message is too long.')).toBeTruthy();
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('offers Stop instead of Send while an answer is being written', () => {
    const p = props();
    renderWithProviders(<AskComposer {...p} streaming />);
    type('more');
    expect(screen.queryByTestId('ask-duncit-send')).toBeNull();
    fireEvent.press(screen.getByTestId('ask-duncit-stop'));
    expect(p.onStop).toHaveBeenCalledTimes(1);
  });

  it('writes the words heard so far while somebody speaks, newest in sight', () => {
    renderWithProviders(
      <AskComposer {...props()} dictation={{ ...dictation('LISTENING'), heard: 'kal ke pods' }} />,
    );
    const heard = screen.getByTestId('ask-duncit-heard');
    expect(heard).toHaveTextContent('kal ke pods');
    expect(heard.props.ellipsizeMode).toBe('head');
  });

  it('offers Live or Live + accuracy check from the arrow beside the mic', () => {
    const setMode = jest.fn();
    renderWithProviders(
      <AskComposer
        {...props()}
        dictation={{ ...dictation(), mode: 'LIVE', setMode, liveSupported: false }}
      />,
    );
    fireEvent.press(screen.getByLabelText('Voice typing options'));
    expect(screen.getByTestId('ask-duncit-dictation-mode-title')).toHaveTextContent('Voice typing');
    expect(screen.getByTestId('ask-duncit-dictation-unavailable')).toBeTruthy();
    expect(screen.getByTestId('ask-duncit-dictation-mode-LIVE').props['aria-checked']).toBe(true);
    const accurate = screen.getByTestId('ask-duncit-dictation-mode-LIVE_ACCURATE');
    expect(accurate.props['aria-checked']).toBe(false);
    expect(accurate).toHaveTextContent('Live + accuracy check', { exact: false });
    fireEvent.press(accurate);
    expect(setMode).toHaveBeenCalledWith('LIVE_ACCURATE');
    expect(screen.queryByTestId('ask-duncit-dictation-mode-title')).toBeNull();
    fireEvent.press(screen.getByLabelText('Voice typing options'));
    fireEvent.press(screen.getByTestId('ask-duncit-dictation-mode-close'));
    expect(screen.queryByTestId('ask-duncit-dictation-mode-title')).toBeNull();
    expect(setMode).toHaveBeenCalledTimes(1);
  });

  it('marks Live + accuracy check when it is the choice, with no warning where live words work', () => {
    renderWithProviders(
      <AskComposer
        {...props()}
        dictation={{
          ...dictation(),
          mode: 'LIVE_ACCURATE',
          setMode: jest.fn(),
          liveSupported: true,
        }}
      />,
    );
    fireEvent.press(screen.getByLabelText('Voice typing options'));
    expect(
      screen.getByTestId('ask-duncit-dictation-mode-LIVE_ACCURATE').props['aria-checked'],
    ).toBe(true);
    expect(screen.queryByTestId('ask-duncit-dictation-unavailable')).toBeNull();
  });

  it('starts listening from the mic, and says when it could not', async () => {
    const p = props();
    const view = renderWithProviders(<AskComposer {...p} />);
    await act(async () => fireEvent.press(screen.getByLabelText('Speak your message')));
    expect(p.dictation.start).toHaveBeenCalledTimes(1);
    view.unmount();

    const refused = {
      ...props(),
      dictation: { ...dictation(), start: jest.fn().mockResolvedValue('PERMISSION') },
    };
    renderWithProviders(<AskComposer {...refused} />);
    await act(async () => fireEvent.press(screen.getByLabelText('Speak your message')));
    expect(await screen.findByText('Allow microphone access to speak your message.')).toBeTruthy();
  });

  it('becomes a live wave while somebody speaks, and done puts the words after what is typed', async () => {
    const { p, listen } = speaking();
    type('find');
    act(() => listen());
    expect(screen.getByTestId('ask-duncit-wave', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('ask-duncit-input')).toBeNull();
    expect(screen.getByText('Listening…', { includeHiddenElements: true })).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByLabelText('Stop and edit')));
    expect(input().props.value).toBe('find spoken words');
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('puts the live words in the box at once on stop and reads the rest behind it, only the mic waiting', async () => {
    const { p, read, listen, finish } = speaking({
      heard: 'is my host account approved',
      words: 'is my host account approved?',
      hold: true,
    });
    type('hi');
    act(() => listen());
    await act(async () => fireEvent.press(screen.getByLabelText('Stop and edit')));
    expect(input().props.value).toBe('hi is my host account approved');
    expect(read).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('ask-duncit-reading')).toHaveTextContent(
      'Turning your voice into text…',
    );
    // Only the mic waits, and says so.
    expect(screen.getByLabelText('Speak your message').props['aria-busy']).toBe(true);
    await act(async () => finish());
    // Untouched meanwhile: the better words replace the live ones.
    expect(input().props.value).toBe('hi is my host account approved?');
    expect(screen.queryByTestId('ask-duncit-reading')).toBeNull();
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('keeps an edit made while the words are still being read', async () => {
    const { listen, finish } = speaking({ heard: 'kal ke pod', words: 'kal ke pods', hold: true });
    act(() => listen());
    await act(async () => fireEvent.press(screen.getByLabelText('Stop and edit')));
    type('kal ke pods please');
    await act(async () => finish());
    expect(input().props.value).toBe('kal ke pods please');
  });

  it('sends what was said at once, and empties the box', async () => {
    const { p, listen } = speaking();
    act(() => listen());
    await act(async () => fireEvent.press(screen.getByLabelText('Stop and send')));
    expect(p.onSend).toHaveBeenCalledWith('spoken words', []);
    expect(input().props.value).toBe('');
  });

  it('sends the live words on screen at once, without waiting for them to be read again', async () => {
    const p = props();
    const stop = jest.fn();
    const cancel = jest.fn();
    renderWithProviders(
      <AskComposer
        {...p}
        dictation={{ ...dictation('LISTENING'), heard: 'am I a host?', stop, cancel }}
      />,
    );
    await act(async () => fireEvent.press(screen.getByLabelText('Stop and send')));
    expect(p.onSend).toHaveBeenCalledWith('am I a host?', []);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps what was said in the box while an answer is still coming', async () => {
    const { p, listen } = speaking({ streaming: true });
    act(() => listen());
    await act(async () => fireEvent.press(screen.getByLabelText('Stop and send')));
    expect(input().props.value).toBe('spoken words');
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('keeps what was said in the box when it is too long to send', async () => {
    const { p, listen } = speaking({ words: 'x'.repeat(21) });
    act(() => listen());
    await act(async () => fireEvent.press(screen.getByLabelText('Stop and send')));
    expect(input().props.value).toBe('x'.repeat(21));
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('throws the sound away on cancel, waits while reading, and says when nothing could be read', async () => {
    const p = {
      ...props(),
      dictation: { ...dictation('LISTENING'), stop: jest.fn().mockResolvedValue(null) },
    };
    const view = renderWithProviders(<AskComposer {...p} />);
    await act(async () => fireEvent.press(screen.getByLabelText('Cancel')));
    expect(p.dictation.cancel).toHaveBeenCalledTimes(1);
    expect(p.dictation.stop).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByLabelText('Stop and edit')));
    expect(
      await screen.findByText('Sorry, I could not catch that. Try again or type it.'),
    ).toBeTruthy();
    view.unmount();

    // Reading never blocks: no bar, the box takes typing and sends, and only the mic waits.
    const reading = { ...props(), dictation: dictation('READING') };
    renderWithProviders(<AskComposer {...reading} />);
    expect(screen.getByRole('status')).toHaveTextContent('Turning your voice into text…');
    expect(
      screen.queryByTestId('ask-duncit-dictation', { includeHiddenElements: true }),
    ).toBeNull();
    type('my pods');
    fireEvent.press(screen.getByTestId('ask-duncit-send'));
    expect(reading.onSend).toHaveBeenCalledWith('my pods', []);
  });

  it('picks a file from the attach button, marks the bar while typing, and lets an error be tapped away', async () => {
    const files = attachments();
    jest
      .mocked(useAskAttachments)
      .mockReturnValue(files as unknown as ReturnType<typeof useAskAttachments>);
    const refused = {
      ...props(),
      dictation: { ...dictation(), start: jest.fn().mockResolvedValue('PERMISSION') },
    };
    renderWithProviders(<AskComposer {...refused} />);
    fireEvent.press(screen.getByLabelText('Attach a file'));
    expect(files.pick).toHaveBeenCalledTimes(1);
    const bar = () => screen.getByTestId('ask-duncit-bar');
    const resting = bar().props.style;
    fireEvent(input(), 'focus');
    expect(bar().props.style).not.toEqual(resting);
    fireEvent(input(), 'blur');
    expect(bar().props.style).toEqual(resting);
    await act(async () => fireEvent.press(screen.getByLabelText('Speak your message')));
    const error = await screen.findByText('Allow microphone access to speak your message.');
    fireEvent.press(error);
    expect(screen.queryByText('Allow microphone access to speak your message.')).toBeNull();
  });

  it('stays usable when the file picker or the microphone breaks', async () => {
    const files = { ...attachments(), pick: jest.fn().mockRejectedValue(new Error('picker gone')) };
    jest
      .mocked(useAskAttachments)
      .mockReturnValue(files as unknown as ReturnType<typeof useAskAttachments>);
    const broken = {
      ...props(),
      dictation: { ...dictation(), start: jest.fn().mockRejectedValue(new Error('no mic')) },
    };
    renderWithProviders(<AskComposer {...broken} />);
    await act(async () => fireEvent.press(screen.getByLabelText('Attach a file')));
    await act(async () => fireEvent.press(screen.getByLabelText('Speak your message')));
    expect(broken.dictation.start).toHaveBeenCalledTimes(1);
    type('still here');
    expect(input().props.value).toBe('still here');
  });

  it('sends a file on its own, and lets it be taken off again', () => {
    const file = { url: 'https://ik/a.pdf', kind: 'PDF', name: 'a.pdf' };
    const files = attachments([file]);
    jest
      .mocked(useAskAttachments)
      .mockReturnValue(files as unknown as ReturnType<typeof useAskAttachments>);
    const p = props();
    renderWithProviders(<AskComposer {...p} />);
    fireEvent.press(screen.getByLabelText('Remove attachment'));
    expect(files.remove).toHaveBeenCalledWith('https://ik/a.pdf');
    fireEvent.press(screen.getByTestId('ask-duncit-send'));
    expect(p.onSend).toHaveBeenCalledWith('', [file]);
    expect(files.clear).toHaveBeenCalled();
  });
});

describe('AskHeader', () => {
  it('shows Beta and the role as text, each on its own line, with only the real buttons to press', () => {
    renderWithProviders(
      <AskHeader
        roleKey="HOST"
        showHistory
        canHandOver
        onHistory={jest.fn()}
        onNew={jest.fn()}
        onHandOver={jest.fn()}
      />,
    );
    expect(screen.getByTestId('ask-duncit-beta')).toHaveTextContent('Beta');
    expect(screen.getByTestId('ask-duncit-role')).toHaveTextContent('Host');
    expect(
      screen.getAllByRole('button').map((b) => b.props.accessibilityLabel ?? b.props['aria-label']),
    ).toEqual(['Back', 'Talk to a person', 'New chat', 'Chat history']);
    fireEvent.press(screen.getByTestId('ask-duncit-back'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});

describe('AskHeader without a role', () => {
  it('shows no role line, and only the buttons the member can use', () => {
    renderWithProviders(
      <AskHeader
        roleKey={null}
        showHistory={false}
        canHandOver={false}
        onHistory={jest.fn()}
        onNew={jest.fn()}
        onHandOver={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('ask-duncit-role')).toBeNull();
    expect(screen.queryByLabelText('Chat history')).toBeNull();
    expect(screen.queryByLabelText('Talk to a person')).toBeNull();
    expect(screen.getByLabelText('New chat')).toBeTruthy();
  });
});

describe('AskEmptyState', () => {
  it('greets the member by name, or plainly when there is none', () => {
    const named = renderWithProviders(<AskEmptyState name="Asha" />);
    expect(screen.getByText('Good to see you, Asha.')).toBeTruthy();
    expect(screen.getByText('How can I help?')).toBeTruthy();
    expect(screen.getByTestId('ask-duncit-orb', { includeHiddenElements: true })).toBeTruthy();
    named.unmount();
    renderWithProviders(<AskEmptyState name={null} />);
    expect(screen.queryByText('Good to see you, Asha.')).toBeNull();
    expect(screen.getByText('How can I help?')).toBeTruthy();
  });
});

describe('AskSuggestionBubbles', () => {
  const suggestions = [
    { id: 'whatCanIDo', label_key: 'askDuncit.suggestions.whatCanIDo', label: null },
    { id: 'own', label_key: null, label: 'Diwali pods' },
  ];

  it.each(['wrap', 'scroll'] as const)('sends its own words (%s)', (layout) => {
    const onPick = jest.fn();
    renderWithProviders(
      <AskEmptyState>
        <AskSuggestionBubbles
          suggestions={suggestions}
          layout={layout}
          disabled={false}
          onPick={onPick}
        />
      </AskEmptyState>,
    );
    fireEvent.press(screen.getByTestId('ask-duncit-suggestion-own'));
    expect(onPick).toHaveBeenCalledWith('Diwali pods');
    expect(screen.getByText('What can I do?')).toBeTruthy();
    expect(screen.getByTestId('ask-duncit-beta-hint')).toBeTruthy();
  });

  it('does nothing while a message is being sent, and takes no room when empty', () => {
    const onPick = jest.fn();
    const view = renderWithProviders(
      <AskSuggestionBubbles suggestions={suggestions} layout="wrap" disabled onPick={onPick} />,
    );
    fireEvent.press(screen.getByTestId('ask-duncit-suggestion-own'));
    expect(onPick).not.toHaveBeenCalled();
    view.unmount();
    renderWithProviders(
      <AskSuggestionBubbles suggestions={[]} layout="scroll" disabled={false} onPick={onPick} />,
    );
    expect(screen.queryByLabelText('Suggested questions')).toBeNull();
  });
});

describe('a message the server did not take', () => {
  const file = { url: 'https://ik.test/a.pdf', kind: 'PDF', name: 'a.pdf' };

  it('goes back in the box with its file', async () => {
    const held = attachments([file]);
    jest
      .mocked(useAskAttachments)
      .mockReturnValue(held as unknown as ReturnType<typeof useAskAttachments>);
    const p = props();
    p.onSend.mockResolvedValue(false);
    renderWithProviders(<AskComposer {...p} />);
    type('find pods');
    await act(async () => fireEvent.press(screen.getByTestId('ask-duncit-send')));
    expect(input().props.value).toBe('find pods');
    expect(held.restore).toHaveBeenCalledWith([file]);
  });

  it('leaves what was typed since alone, and a taken one gone', async () => {
    let answer: (taken: boolean) => void = () => undefined;
    const p = props();
    p.onSend.mockReturnValueOnce(new Promise<boolean>((resolve) => (answer = resolve)));
    renderWithProviders(<AskComposer {...p} />);
    type('find pods');
    fireEvent.press(screen.getByTestId('ask-duncit-send'));
    type('clubs');
    await act(async () => answer(false));
    expect(input().props.value).toBe('clubs');
    p.onSend.mockResolvedValue(true);
    await act(async () => fireEvent.press(screen.getByTestId('ask-duncit-send')));
    expect(input().props.value).toBe('');
  });
});
