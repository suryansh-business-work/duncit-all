/**
 * Dictation in the browser: the microphone is asked for only on start and always
 * let go; the wave follows the microphone; done reads the words, cancel throws
 * the sound away; and the bar's three buttons say what they do. A browser with
 * no speech engine (jsdom has none) always reads the words on the server.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { DICTATION_BARS, DICTATION_TICK_MS } from '@duncit/utils';
import { DictationBar } from '../src/dictation/DictationBar';
import { useDictation } from '../src/dictation/useDictation';
import { closed, FakeRecorder, getUserMedia, meter, stream, stubBrowser, track } from './helpers/dictationFakes';

beforeEach(() => {
  vi.useFakeTimers();
  stubBrowser();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const hook = (transcribe = vi.fn(async () => 'kal ke pods')) => ({ transcribe, ...renderHook(() => useDictation(transcribe, { lang: 'en-IN' })) });

describe('useDictation', () => {
  it('listens, draws the wave and reads what was said when done', async () => {
    const { result, transcribe } = hook();
    expect(result.current.phase).toBe('IDLE');
    expect(result.current.levels).toHaveLength(DICTATION_BARS);
    expect(getUserMedia).not.toHaveBeenCalled();
    await act(async () => expect(await result.current.start()).toBeNull());
    expect(result.current.phase).toBe('LISTENING');
    meter.swing = 16;
    act(() => vi.advanceTimersByTime(DICTATION_TICK_MS));
    expect(result.current.levels.at(-1)).toBe(0.5);
    expect(result.current.levels).toHaveLength(DICTATION_BARS);
    FakeRecorder.last?.say(10);
    FakeRecorder.last?.say(0);
    let heard: string | null = null;
    await act(async () => {
      heard = await result.current.stop();
    });
    expect(heard).toBe('kal ke pods');
    expect((transcribe.mock.calls[0] as unknown as [Blob])[0]).toMatchObject({ size: 10, type: 'audio/webm' });
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(result.current.phase).toBe('IDLE');
  });

  it('reads nothing when nothing was recorded, or when it was not listening', async () => {
    const { result, transcribe } = hook();
    await act(async () => expect(await result.current.stop()).toBeNull());
    await act(async () => {
      await result.current.start();
    });
    await act(async () => expect(await result.current.stop()).toBeNull());
    expect(transcribe).not.toHaveBeenCalled();
  });

  it('a failure to read is thrown, and it stops all the same', async () => {
    const { result } = hook(vi.fn(async () => Promise.reject(new Error('offline'))));
    await act(async () => {
      await result.current.start();
    });
    FakeRecorder.last?.say(4);
    await act(async () => {
      await expect(result.current.stop()).rejects.toThrow('offline');
    });
    expect(result.current.phase).toBe('IDLE');
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('cancel throws the sound away', async () => {
    const { result, transcribe } = hook();
    await act(async () => {
      await result.current.cancel();
      await result.current.start();
    });
    FakeRecorder.last?.say(4);
    await act(async () => {
      await result.current.cancel();
    });
    expect(transcribe).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(result.current.phase).toBe('IDLE');
  });

  it('says why it cannot listen', async () => {
    const { result } = hook();
    getUserMedia.mockRejectedValueOnce(new Error('denied'));
    await act(async () => expect(await result.current.start()).toBe('PERMISSION'));
    vi.stubGlobal('MediaRecorder', class {
      constructor() {
        throw new Error('no codec');
      }
    });
    await act(async () => expect(await result.current.start()).toBe('UNSUPPORTED'));
    expect(track.stop).toHaveBeenCalledTimes(1);
    vi.stubGlobal('MediaRecorder', undefined);
    await act(async () => expect(await result.current.start()).toBe('UNSUPPORTED'));
    expect(result.current.phase).toBe('IDLE');
  });

  it('records without a wave where the browser cannot measure, and lets go when the page is left', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const { result, unmount } = hook();
    await act(async () => {
      await result.current.start();
    });
    act(() => vi.advanceTimersByTime(DICTATION_TICK_MS * 3));
    expect(result.current.levels.every((level) => level === 0)).toBe(true);
    unmount();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(closed).not.toHaveBeenCalled();
  });
});

describe('useDictation left while the browser asks for the microphone', () => {
  it('lets the microphone go and records nothing', async () => {
    let allow: () => void = () => undefined;
    getUserMedia.mockImplementationOnce(() => new Promise((resolve) => (allow = () => resolve(stream))));
    const { result, unmount } = hook();
    const before = FakeRecorder.last;
    const starting = result.current.start();
    unmount();
    allow();
    await act(async () => expect(await starting).toBeNull());
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(FakeRecorder.last).toBe(before);
  });
});

describe('DictationBar', () => {
  const labels = { cancel: 'Cancel', done: 'Done', send: 'Send now', listening: 'Listening', reading: 'Reading' };

  it('shows the wave and finishes the way each button says', () => {
    const onEnd = vi.fn();
    render(<DictationBar levels={[0, 0.5, 1]} reading={false} labels={labels} onEnd={onEnd} />);
    expect(screen.getByRole('status')).toHaveTextContent('Listening');
    expect(screen.getByTestId('dictation-wave').children).toHaveLength(DICTATION_BARS);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send now' }));
    expect(onEnd.mock.calls).toEqual([['CANCEL'], ['KEEP'], ['SEND']]);
  });

  it('waits while the words are read', () => {
    render(<DictationBar levels={[]} reading labels={labels} onEnd={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Reading');
    expect(screen.queryByTestId('dictation-wave')).toBeNull();
    for (const name of ['Cancel', 'Done', 'Send now']) expect(screen.getByRole('button', { name })).toBeDisabled();
  });

  it('writes the words heard so far above the wave, and nothing when none were', () => {
    const { rerender } = render(<DictationBar levels={[]} reading={false} labels={labels} onEnd={vi.fn()} />);
    expect(screen.queryByTestId('dictation-heard')).toBeNull();
    rerender(<DictationBar levels={[]} reading={false} heard="kal ke pods" labels={labels} onEnd={vi.fn()} />);
    expect(screen.getByTestId('dictation-heard')).toHaveTextContent('kal ke pods');
  });
});
