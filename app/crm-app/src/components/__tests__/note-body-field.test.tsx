import { useEffect } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useForm } from 'react-hook-form';

import { NoteBodyField } from '@/components/NoteBodyField';
import { useLocaleStore } from '@/stores/locale.store';
import { renderWithTheme } from '@/test-utils';

const speech = ExpoSpeechRecognitionModule as unknown as Record<
  'isRecognitionAvailable' | 'requestPermissionsAsync' | 'start' | 'stop' | 'abort',
  jest.Mock
>;
type Handler = (event: Record<string, unknown>) => void;
const handlers: Record<string, Handler> = {};
/** What the recognizer would send, as it sends it. */
const emit = (name: string, event: Record<string, unknown> = {}) =>
  act(() => handlers[name]?.(event));
const heard = (transcript: string, isFinal: boolean) =>
  emit('result', { isFinal, results: [{ transcript }] });

let read: () => string = () => '';

function Note({ initial = '' }: Readonly<{ initial?: string | null }>) {
  const { control, getValues } = useForm<{ body?: string }>({
    defaultValues: { body: initial ?? undefined },
  });
  useEffect(() => {
    read = () => getValues('body') ?? '';
  }, [getValues]);
  return <NoteBodyField control={control} name="body" label="Note" testID="note" />;
}

const tapMic = async () => {
  fireEvent.press(screen.getByTestId('note-mic'));
  await waitFor(() => expect(speech.requestPermissionsAsync).toHaveBeenCalled());
};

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

describe('the note mic', () => {
  it('is not drawn on a phone without a speech recognizer', () => {
    speech.isRecognitionAvailable.mockReturnValue(false);
    renderWithTheme(<Note />);
    expect(screen.queryByTestId('note-mic')).toBeNull();
    expect(screen.getByTestId('note')).toBeOnTheScreen();
  });

  it('is not drawn when the recognizer cannot even be asked', () => {
    speech.isRecognitionAvailable.mockImplementation(() => {
      throw new Error('no native module');
    });
    renderWithTheme(<Note />);
    expect(screen.queryByTestId('note-mic')).toBeNull();
  });

  it('writes the words in as they are heard, after what was typed, and stops on tap', async () => {
    renderWithTheme(<Note initial="Met owner." />);
    expect(screen.getByLabelText('Speak the note')).toBeOnTheScreen();
    await tapMic();
    expect(speech.start).toHaveBeenCalledWith(
      expect.objectContaining({ lang: 'en-IN', continuous: true, interimResults: true }),
    );
    expect(screen.getByTestId('note-listening')).toHaveTextContent(/Listening/);
    heard('wants a', false);
    expect(read()).toBe('Met owner. wants a');
    heard('wants a demo', true);
    heard('on Friday', false);
    expect(read()).toBe('Met owner. wants a demo on Friday');
    fireEvent.press(screen.getByLabelText('Stop listening'));
    expect(speech.stop).toHaveBeenCalled();
    expect(screen.queryByTestId('note-listening')).toBeNull();
    emit('end');
    expect(read()).toBe('Met owner. wants a demo on Friday');
    // Once stopped, a late event changes nothing.
    heard('ignored', true);
    expect(read()).toBe('Met owner. wants a demo on Friday');
  });

  it('starts from an empty box, and skips a result that carries no words', async () => {
    renderWithTheme(<Note initial={null} />);
    await tapMic();
    emit('result', { isFinal: true, results: [] });
    expect(read()).toBe('');
    heard('hello', true);
    expect(read()).toBe('hello');
  });

  it('listens in Hindi when the app is in Hindi', async () => {
    useLocaleStore.setState({ locale: 'hi-IN' });
    renderWithTheme(<Note />);
    await tapMic();
    expect(speech.start).toHaveBeenCalledWith(expect.objectContaining({ lang: 'hi-IN' }));
  });

  it('keeps listening across the pauses where older Android stops', async () => {
    renderWithTheme(<Note />);
    await tapMic();
    heard('first part', false);
    emit('end');
    expect(speech.start).toHaveBeenCalledTimes(2);
    heard('second part', true);
    expect(read()).toBe('first part second part');
  });

  it('says when the microphone is not allowed, and the note can still be typed', async () => {
    speech.requestPermissionsAsync.mockResolvedValue({ granted: false });
    renderWithTheme(<Note />);
    await tapMic();
    expect(await screen.findByTestId('note-mic-problem')).toHaveTextContent(/Allow the microphone/);
    expect(speech.start).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByTestId('note'), 'Typed instead');
    expect(read()).toBe('Typed instead');
  });

  it('says it could not hear when listening fails to start', async () => {
    speech.start.mockImplementation(() => {
      throw new Error('busy');
    });
    renderWithTheme(<Note />);
    await tapMic();
    expect(await screen.findByTestId('note-mic-problem')).toHaveTextContent(/Could not hear you/);
    expect(screen.queryByTestId('note-listening')).toBeNull();
  });

  it('ignores a pause with nobody speaking, but stops on a real error', async () => {
    renderWithTheme(<Note />);
    await tapMic();
    emit('error', { error: 'no-speech' });
    expect(screen.getByTestId('note-listening')).toBeOnTheScreen();
    emit('error', { error: 'network' });
    expect(screen.getByTestId('note-mic-problem')).toHaveTextContent(/Could not hear you/);
    expect(screen.queryByTestId('note-listening')).toBeNull();
  });

  it('says it could not hear when listening cannot start again after a pause', async () => {
    renderWithTheme(<Note />);
    await tapMic();
    speech.start.mockImplementation(() => {
      throw new Error('busy');
    });
    emit('end');
    expect(screen.getByTestId('note-mic-problem')).toBeOnTheScreen();
  });

  it('gives the microphone back when the screen is left while listening, and not otherwise', async () => {
    const first = renderWithTheme(<Note />);
    first.unmount();
    expect(speech.abort).not.toHaveBeenCalled();
    const second = renderWithTheme(<Note />);
    await tapMic();
    second.unmount();
    expect(speech.abort).toHaveBeenCalled();
  });

  it('ignores events that arrive when it is not listening', () => {
    renderWithTheme(<Note initial="Typed" />);
    heard('stray', true);
    emit('error', { error: 'network' });
    emit('end');
    expect(read()).toBe('Typed');
    expect(screen.queryByTestId('note-mic-problem')).toBeNull();
  });
});
