import { act, renderHook } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import {
  TUTORIAL_AUDIO_KEY,
  TUTORIAL_CAPTIONS_KEY,
  useTutorialPlayerPrefs,
} from '@/hooks/useTutorialPlayerPrefs';
import { getItem, setItem } from '@/services/secure-storage';

jest.mock('@/services/secure-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const read = getItem as jest.Mock;
const write = setItem as jest.Mock;

async function setup() {
  const view = renderHook(() => useTutorialPlayerPrefs());
  await act(async () => undefined);
  return view;
}

beforeEach(() => {
  jest.clearAllMocks();
  read.mockResolvedValue(null);
  write.mockResolvedValue(undefined);
});

describe('useTutorialPlayerPrefs', () => {
  it('restores the saved subtitles choice', async () => {
    read.mockResolvedValue('hi');
    const { result } = await setup();
    expect(read).toHaveBeenCalledWith(TUTORIAL_CAPTIONS_KEY);
    expect(result.current.captions).toBe('hi');
  });

  it('treats nothing or junk saved as no choice, so the UI language decides', async () => {
    read.mockResolvedValue('klingon');
    const { result } = await setup();
    expect(result.current.captions).toBeNull();
  });

  it('remembers a new choice', async () => {
    const { result } = await setup();
    await act(async () => result.current.setCaptions('off'));
    expect(result.current.captions).toBe('off');
    expect(write).toHaveBeenCalledWith(TUTORIAL_CAPTIONS_KEY, 'off');
  });

  it('restores and remembers the language it is heard in', async () => {
    read.mockImplementation((key: string) =>
      Promise.resolve(key === TUTORIAL_AUDIO_KEY ? 'hi' : null),
    );
    const { result } = await setup();
    expect(result.current.audio).toBe('hi');
    await act(async () => result.current.setAudio('en'));
    expect(result.current.audio).toBe('en');
    expect(write).toHaveBeenCalledWith(TUTORIAL_AUDIO_KEY, 'en');
  });

  it('keeps the text small until it is opened', async () => {
    const { result } = await setup();
    expect(result.current.textOpen).toBe(false);
    act(() => result.current.setTextOpen(true));
    expect(result.current.textOpen).toBe(true);
  });

  it('starts at normal speed and keeps the speed picked', async () => {
    const { result } = await setup();
    expect(result.current.rate).toBe(1);
    act(() => result.current.setRate(1.5));
    expect(result.current.rate).toBe(1.5);
  });

  it('logs storage that cannot be read or written, and carries on', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    read.mockRejectedValue(new Error('locked'));
    write.mockRejectedValue(new Error('full'));
    const { result } = await setup();
    expect(warn).toHaveBeenCalledWith('tutorials', 'captions-read', { error: expect.any(Error) });
    await act(async () => result.current.setCaptions('en'));
    expect(result.current.captions).toBe('en');
    expect(warn).toHaveBeenCalledWith('tutorials', 'captions-save', { error: expect.any(Error) });
    await act(async () => result.current.setAudio('hi'));
    expect(result.current.audio).toBe('hi');
    expect(warn).toHaveBeenCalledWith('tutorials', 'audio-read', { error: expect.any(Error) });
    expect(warn).toHaveBeenCalledWith('tutorials', 'audio-save', { error: expect.any(Error) });
    warn.mockRestore();
  });
});
