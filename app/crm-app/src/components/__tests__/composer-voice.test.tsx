import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';

import { WaMessageForm } from '@/forms/wa-message';
import { AskAiComposer } from '@/screens/lead/tabs/AskAiComposer';
import { useLocaleStore } from '@/stores/locale.store';
import { renderWithTheme } from '@/test-utils';
import { ChatComposer } from '@/screens/agent/ChatComposer';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/services/upload', () => ({ uploadFile: jest.fn() }));

/** The chat boxes' mic (the phone's own recognizer, live words) and their round Send. */

const speech = ExpoSpeechRecognitionModule as unknown as Record<
  'isRecognitionAvailable' | 'requestPermissionsAsync' | 'start' | 'stop' | 'abort',
  jest.Mock
>;
type Handler = (event: Record<string, unknown>) => void;
const handlers: Record<string, Handler> = {};
const emit = (name: string, event: Record<string, unknown> = {}) =>
  act(() => handlers[name]?.(event));
const heard = (transcript: string, isFinal: boolean) =>
  emit('result', { isFinal, results: [{ transcript }] });

const tapMic = async (id: string) => {
  fireEvent.press(screen.getByTestId(`${id}-mic`));
  await waitFor(() => expect(speech.requestPermissionsAsync).toHaveBeenCalled());
};
const valueOf = (id: string): unknown => screen.getByTestId(id).props.value;

beforeEach(() => {
  jest.clearAllMocks();
  speech.isRecognitionAvailable.mockReturnValue(true);
  speech.requestPermissionsAsync.mockResolvedValue({ granted: true });
  speech.start.mockImplementation(() => undefined);
  (useSpeechRecognitionEvent as jest.Mock).mockImplementation((name: string, handler: Handler) => {
    handlers[name] = handler;
  });
  useLocaleStore.setState({ locale: 'en-IN' });
});

describe('the assistants’ chat box', () => {
  const onSend = jest.fn();
  const chat = (over: { busy?: boolean; disabled?: boolean } = {}) => (
    <ChatComposer
      placeholder="Ask"
      label="Message"
      sendLabel="Send"
      busy={over.busy ?? false}
      disabled={over.disabled}
      onSend={onSend}
      testID="chat"
    />
  );

  it('has no mic on a phone without a speech recognizer', () => {
    speech.isRecognitionAvailable.mockReturnValue(false);
    renderWithTheme(chat());
    expect(screen.queryByTestId('chat-mic')).toBeNull();
    expect(screen.getByTestId('chat-send')).toBeOnTheScreen();
  });

  it('writes heard words after what was typed, and stops on tap', async () => {
    renderWithTheme(chat());
    fireEvent.changeText(screen.getByTestId('chat'), 'Create a pod');
    expect(screen.getByLabelText('Speak your message')).toBeOnTheScreen();
    await tapMic('chat');
    expect(speech.start).toHaveBeenCalledWith(expect.objectContaining({ lang: 'en-IN' }));
    expect(screen.getByTestId('chat-listening')).toHaveTextContent(/Listening/);
    heard('for Sunday', false);
    expect(valueOf('chat')).toBe('Create a pod for Sunday');
    fireEvent.press(screen.getByLabelText('Stop listening'));
    expect(speech.stop).toHaveBeenCalled();
    expect(screen.queryByTestId('chat-listening')).toBeNull();
    emit('end');
    expect(valueOf('chat')).toBe('Create a pod for Sunday');
  });

  it('sends the trimmed text and empties the box; Send is off while the box is blank', () => {
    renderWithTheme(chat());
    expect(screen.getByTestId('chat-send')).toBeDisabled();
    fireEvent.changeText(screen.getByTestId('chat'), '   ');
    fireEvent.press(screen.getByTestId('chat-send'));
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByTestId('chat'), '  create 2 pods  ');
    expect(screen.getByLabelText('Send')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('chat-send'));
    expect(onSend).toHaveBeenCalledWith('create 2 pods');
    expect(valueOf('chat')).toBe('');
    expect(speech.stop).not.toHaveBeenCalled();
  });

  it('shows a spinner instead of Send while an answer is on its way', () => {
    renderWithTheme(chat({ busy: true }));
    expect(screen.queryByTestId('chat-send')).toBeNull();
    expect(screen.getByTestId('chat-send-busy')).toBeOnTheScreen();
    expect(screen.getByLabelText('Sending…')).toBeOnTheScreen();
    expect(screen.getByTestId('chat-mic')).toBeDisabled();
  });

  it('stops listening first when Send is tapped mid-sentence, then sends it all', async () => {
    renderWithTheme(chat());
    await tapMic('chat');
    heard('book the court', true);
    heard('at six', false);
    fireEvent.press(screen.getByTestId('chat-send'));
    expect(onSend).toHaveBeenCalledWith('book the court at six');
    expect(speech.stop.mock.invocationCallOrder[0]).toBeLessThan(
      onSend.mock.invocationCallOrder[0] ?? 0,
    );
    expect(screen.queryByTestId('chat-listening')).toBeNull();
    // The recognizer's last words arrive after the send: the emptied box stays empty.
    heard('at six pm', true);
    emit('end');
    expect(valueOf('chat')).toBe('');
    // The next tap of the mic listens again and writes again.
    await tapMic('chat');
    heard('thanks', true);
    expect(valueOf('chat')).toBe('thanks');
  });

  it('lets a mic that is listening be stopped even once the chat is busy', async () => {
    const view = renderWithTheme(chat());
    await tapMic('chat');
    view.rerender(chat({ busy: true }));
    expect(screen.getByTestId('chat-mic')).not.toBeDisabled();
    fireEvent.press(screen.getByTestId('chat-mic'));
    expect(speech.stop).toHaveBeenCalled();
  });

  it('turns the mic off with the box when the assistant cannot answer', () => {
    renderWithTheme(chat({ disabled: true }));
    expect(screen.getByTestId('chat-mic')).toBeDisabled();
    expect(screen.getByTestId('chat-send')).toBeDisabled();
  });

  it('says when the microphone is not allowed', async () => {
    speech.requestPermissionsAsync.mockResolvedValue({ granted: false });
    renderWithTheme(chat());
    await tapMic('chat');
    expect(await screen.findByTestId('chat-mic-problem')).toHaveTextContent(
      'Allow the microphone to speak your message. You can still type it.',
    );
    expect(speech.start).not.toHaveBeenCalled();
  });

  it('says it could not hear when listening fails', async () => {
    speech.start.mockImplementation(() => {
      throw new Error('busy');
    });
    renderWithTheme(chat());
    await tapMic('chat');
    expect(await screen.findByTestId('chat-mic-problem')).toHaveTextContent(
      'Could not hear you. Try again, or type your message.',
    );
  });
});

describe('Ask AI on a lead', () => {
  it('stops listening, then asks the whole question; a failed one goes back in the box', async () => {
    const onSend = jest.fn(async () => false);
    renderWithTheme(<AskAiComposer busy={false} onSend={onSend} />);
    fireEvent.changeText(screen.getByTestId('crm-ask-ai-input'), 'Summarise');
    await tapMic('crm-ask-ai');
    heard('the last call', false);
    expect(valueOf('crm-ask-ai-input')).toBe('Summarise the last call');
    await act(async () => fireEvent.press(screen.getByTestId('crm-ask-ai-send')));
    expect(speech.stop).toHaveBeenCalled();
    expect(onSend).toHaveBeenCalledWith('Summarise the last call');
    expect(valueOf('crm-ask-ai-input')).toBe('Summarise the last call');
  });

  it('keeps the box empty after a question that went through, and is off when blank', async () => {
    const onSend = jest.fn(async () => true);
    renderWithTheme(<AskAiComposer busy={false} onSend={onSend} />);
    expect(screen.getByTestId('crm-ask-ai-send')).toBeDisabled();
    fireEvent.changeText(screen.getByTestId('crm-ask-ai-input'), '  Next step?  ');
    await act(async () => fireEvent.press(screen.getByTestId('crm-ask-ai-send')));
    expect(onSend).toHaveBeenCalledWith('Next step?');
    expect(valueOf('crm-ask-ai-input')).toBe('');
  });

  it('shows a spinner while the answer is on its way', () => {
    renderWithTheme(<AskAiComposer busy onSend={jest.fn(async () => true)} />);
    expect(screen.getByTestId('crm-ask-ai-send-busy')).toBeOnTheScreen();
    expect(screen.queryByTestId('crm-ask-ai-send')).toBeNull();
  });
});

describe('the WhatsApp message box', () => {
  it('writes heard words into the message, and Send stops listening and sends them', async () => {
    const onSubmit = jest.fn(async () => true);
    renderWithTheme(<WaMessageForm disabled={false} sending={false} onSubmit={onSubmit} />);
    fireEvent.changeText(screen.getByTestId('wa-message-text'), 'Hi');
    await tapMic('wa-message');
    heard('see you Sunday', false);
    expect(valueOf('wa-message-text')).toBe('Hi see you Sunday');
    expect(screen.getByTestId('wa-message-listening')).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByTestId('wa-message-send')));
    expect(speech.stop).toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ text: 'Hi see you Sunday' }));
    emit('end');
    expect(valueOf('wa-message-text')).toBe('');
  });

  it('shows a spinner instead of Send while sending, and the mic off while sending', () => {
    const view = renderWithTheme(
      <WaMessageForm disabled={false} sending onSubmit={jest.fn(async () => true)} />,
    );
    expect(screen.getByTestId('wa-message-send-busy')).toBeOnTheScreen();
    expect(screen.queryByTestId('wa-message-send')).toBeNull();
    expect(screen.getByTestId('wa-message-mic')).toBeDisabled();
    view.rerender(<WaMessageForm disabled sending={false} onSubmit={jest.fn(async () => true)} />);
    expect(screen.getByTestId('wa-message-send')).toBeDisabled();
  });
});
