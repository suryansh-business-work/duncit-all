import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { AskComposer } from '@/components/ask-duncit/AskComposer';
import { AskHeader } from '@/components/ask-duncit/AskHeader';
import { AskEmptyState, AskSuggestionBubbles } from '@/components/ask-duncit/AskSuggestions';
import { useAskAttachments } from '@/components/ask-duncit/useAskAttachments';
import { useAiLimitStore } from '@/stores/ai-limit.store';
import { renderWithProviders } from '@/utils/test-utils';

/** The native twins of mWeb's Composer, header and suggestion tests. */

jest.mock('@/components/ask-duncit/useAskAttachments', () => ({ useAskAttachments: jest.fn() }));

const attachments = (items: unknown[] = []) => ({
  items,
  uploading: false,
  pick: jest.fn().mockResolvedValue(undefined),
  remove: jest.fn(),
  clear: jest.fn(),
});

const props = () => ({
  streaming: false,
  sending: false,
  maxChars: 20,
  maxAttachments: 2,
  voiceEnabled: true,
  recording: false,
  transcribing: false,
  onSend: jest.fn(),
  onStop: jest.fn(),
  onRecordStart: jest.fn().mockResolvedValue(null),
  onRecordStop: jest.fn().mockResolvedValue('spoken words'),
});
const input = () => screen.getByTestId('ask-duncit-input');
const type = (value: string) => fireEvent.changeText(input(), value);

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
    expect(p.onRecordStart).not.toHaveBeenCalled();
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

  it('adds what was dictated after what is typed, and says when the mic could not start', async () => {
    const p = props();
    const view = renderWithProviders(<AskComposer {...p} recording />);
    type('find');
    await act(async () => fireEvent.press(screen.getByLabelText('Stop recording')));
    await waitFor(() => expect(input().props.value).toBe('find spoken words'));
    view.unmount();

    renderWithProviders(
      <AskComposer {...props()} onRecordStart={jest.fn().mockResolvedValue('PERMISSION')} />,
    );
    await act(async () => fireEvent.press(screen.getByLabelText('Speak your message')));
    expect(await screen.findByText('Allow microphone access to speak your message.')).toBeTruthy();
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
    ).toEqual(['Talk to a person', 'New chat', 'Chat history']);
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
