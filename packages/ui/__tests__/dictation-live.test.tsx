/**
 * Live dictation in the browser: where the browser has a speech engine the
 * words appear while somebody speaks, carry on across the engine's own pauses,
 * and are the words in the Live mode; Live + accuracy check reads the recording
 * on the server and its words win, the live ones standing in when it fails. An
 * engine that breaks off falls back to the server. The mode is chosen from the
 * arrow beside the mic and remembered on the browser.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { DICTATION_MODE_STORAGE_KEY } from '@duncit/utils';
import { DictationMicButton } from '../src/dictation/DictationMicButton';
import { LIVE_STOP_WAIT_MS } from '../src/dictation/liveSpeech';
import { useDictation } from '../src/dictation/useDictation';
import { useDictationMode } from '../src/dictation/useDictationMode';
import { FakeEngine, FakeRecorder, stubBrowser, track } from './helpers/dictationFakes';

beforeEach(() => {
  vi.useFakeTimers();
  stubBrowser();
  vi.stubGlobal('SpeechRecognition', FakeEngine);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const hook = (transcribe = vi.fn(async (_audio: Blob): Promise<string | null> => 'kal ke pods dikhao')) => ({
  transcribe,
  ...renderHook(() => useDictation(transcribe, { lang: 'hi-IN' })),
});

type Hooked = ReturnType<typeof hook>['result'];

const listen = async (result: Hooked) => {
  await act(async () => expect(await result.current.start()).toBeNull());
};

const finish = async (result: Hooked) => {
  let words: string | null = 'unset';
  await act(async () => {
    words = await result.current.stop();
  });
  return words;
};

describe('live words', () => {
  it('appear while speaking, carry on after the engine pauses, and are the words in Live', async () => {
    const { result, transcribe } = hook();
    expect(result.current.liveSupported).toBe(true);
    expect(result.current.mode).toBe('LIVE');
    await listen(result);
    const first = FakeEngine.last;
    expect(first).toMatchObject({ lang: 'hi-IN', continuous: true, interimResults: true });
    act(() => first.hear([['kal ke', true], ['pods', false]]));
    expect(result.current.heard).toBe('kal ke pods');
    act(() => first.end());
    expect(FakeEngine.all).toHaveLength(2);
    act(() => FakeEngine.last.hear([['', false], ['dikhao', false]]));
    expect(result.current.heard).toBe('kal ke pods dikhao');
    FakeRecorder.last?.say(8);
    expect(await finish(result)).toBe('kal ke pods dikhao');
    expect(transcribe).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(result.current.phase).toBe('IDLE');
    expect(result.current.heard).toBe('');
  });

  it("uses the browser's prefixed engine too, and a pause with nobody speaking just listens again", async () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', FakeEngine);
    const { result } = hook();
    expect(result.current.liveSupported).toBe(true);
    await listen(result);
    act(() => {
      FakeEngine.last.fail('no-speech');
      FakeEngine.last.end();
    });
    act(() => FakeEngine.last.hear([['pods', true]]));
    expect(FakeEngine.all).toHaveLength(2);
    expect(await finish(result)).toBe('pods');
  });

  it('is nothing at all when nobody spoke', async () => {
    const { result, transcribe } = hook();
    await listen(result);
    expect(await finish(result)).toBeNull();
    expect(transcribe).not.toHaveBeenCalled();
  });

  it('stops waiting for an engine that never hands over its last words', async () => {
    FakeEngine.endsOnStop = false;
    const { result } = hook();
    await listen(result);
    act(() => FakeEngine.last.hear([['pods', false]]));
    let words: string | null = 'unset';
    await act(async () => {
      const done = result.current.stop().then((heard) => {
        words = heard;
      });
      await vi.advanceTimersByTimeAsync(LIVE_STOP_WAIT_MS);
      await done;
    });
    expect(words).toBe('pods');
  });

  it('cancel and leaving the page stop the engine and keep nothing', async () => {
    const { result, transcribe, unmount } = hook();
    await listen(result);
    act(() => FakeEngine.last.hear([['pods', false]]));
    await act(async () => {
      await result.current.cancel();
    });
    expect(FakeEngine.last.abort).toHaveBeenCalledTimes(1);
    expect(result.current.heard).toBe('');
    await listen(result);
    unmount();
    expect(FakeEngine.last.abort).toHaveBeenCalledTimes(1);
    expect(transcribe).not.toHaveBeenCalled();
  });
});

describe('the server reads the recording', () => {
  it('in Live + accuracy check, and its words win', async () => {
    const { result, transcribe } = hook();
    act(() => result.current.setMode('LIVE_ACCURATE'));
    expect(globalThis.localStorage.getItem(DICTATION_MODE_STORAGE_KEY)).toBe('LIVE_ACCURATE');
    await listen(result);
    act(() => FakeEngine.last.hear([['kal ke pod', true]]));
    FakeRecorder.last?.say(8);
    expect(await finish(result)).toBe('kal ke pods dikhao');
    expect(transcribe).toHaveBeenCalledTimes(1);
  });

  it('in Live + accuracy check, the live words stand when the server hears nothing or fails', async () => {
    const transcribe = vi.fn<(audio: Blob) => Promise<string | null>>().mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('offline'));
    const { result } = hook(transcribe);
    act(() => result.current.setMode('LIVE_ACCURATE'));
    for (let round = 0; round < 2; round += 1) {
      await listen(result);
      act(() => FakeEngine.last.hear([['kal ke pods', true]]));
      FakeRecorder.last?.say(8);
      expect(await finish(result)).toBe('kal ke pods');
    }
    expect(transcribe).toHaveBeenCalledTimes(2);
  });

  it('when the engine breaks off, even in Live', async () => {
    const { result, transcribe } = hook();
    await listen(result);
    act(() => {
      FakeEngine.last.hear([['kal ke', false]]);
      FakeEngine.last.fail('network');
      FakeEngine.last.end();
    });
    expect(FakeEngine.all).toHaveLength(1);
    FakeRecorder.last?.say(8);
    expect(await finish(result)).toBe('kal ke pods dikhao');
    expect(transcribe).toHaveBeenCalledTimes(1);
  });

  it('when the engine will not start, or will not listen again after a pause', async () => {
    const { result, transcribe } = hook();
    FakeEngine.refusals = 1;
    await listen(result);
    FakeRecorder.last?.say(8);
    expect(await finish(result)).toBe('kal ke pods dikhao');
    await listen(result);
    act(() => FakeEngine.last.hear([['kal ke', true]]));
    FakeEngine.refusals = 1;
    act(() => FakeEngine.last.end());
    FakeRecorder.last?.say(8);
    expect(await finish(result)).toBe('kal ke pods dikhao');
    expect(transcribe).toHaveBeenCalledTimes(2);
  });
});

describe('useDictationMode', () => {
  it('starts on the saved choice, and on Live when what was saved is unknown', () => {
    globalThis.localStorage.setItem(DICTATION_MODE_STORAGE_KEY, 'LIVE_ACCURATE');
    expect(renderHook(() => useDictationMode()).result.current[0]).toBe('LIVE_ACCURATE');
    globalThis.localStorage.setItem(DICTATION_MODE_STORAGE_KEY, 'SHOUT');
    expect(renderHook(() => useDictationMode()).result.current[0]).toBe('LIVE');
  });

  it('still works where the browser blocks storage, for as long as the page is open', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useDictationMode());
    expect(result.current[0]).toBe('LIVE');
    act(() => result.current[1]('LIVE_ACCURATE'));
    expect(result.current[0]).toBe('LIVE_ACCURATE');
  });
});

describe('DictationMicButton', () => {
  const labels = {
    open: 'Voice typing options',
    title: 'Voice typing',
    unavailable: 'Not here',
    modes: { LIVE: { label: 'Live', hint: 'As you speak' }, LIVE_ACCURATE: { label: 'Accurate', hint: 'Read again' } },
  };
  const mic = { micLabel: 'Speak', micIcon: <span>mic</span>, labels };

  it('is only the mic when there is no choice to make', () => {
    const onStart = vi.fn();
    render(<DictationMicButton {...mic} onStart={onStart} />);
    expect(screen.queryByRole('button', { name: 'Voice typing options' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Speak' }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('opens the options above the mic from the arrow, marks the choice, and changes it', () => {
    const onModeChange = vi.fn();
    render(<DictationMicButton {...mic} onStart={vi.fn()} mode="LIVE" onModeChange={onModeChange} />);
    const arrow = screen.getByRole('button', { name: 'Voice typing options' });
    expect(arrow).toHaveAttribute('aria-haspopup', 'menu');
    fireEvent.click(arrow);
    expect(arrow).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('menu');
    expect(within(menu).getByText('Voice typing')).toBeInTheDocument();
    expect(within(menu).getByRole('menuitemradio', { name: /Live/ })).toHaveAttribute('aria-checked', 'true');
    expect(within(menu).queryByText('Not here')).toBeNull();
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: /Accurate/ }));
    expect(onModeChange).toHaveBeenCalledWith('LIVE_ACCURATE');
    act(() => vi.runAllTimers());
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('says when this browser has no live words, and closes without a choice', () => {
    const onModeChange = vi.fn();
    render(<DictationMicButton {...mic} onStart={vi.fn()} mode="LIVE_ACCURATE" onModeChange={onModeChange} liveSupported={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Voice typing options' }));
    expect(screen.getByText('Not here')).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: /Accurate/ })).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    act(() => vi.runAllTimers());
    expect(screen.queryByRole('menu')).toBeNull();
    expect(onModeChange).not.toHaveBeenCalled();
  });

  it('looks off and can still be pressed when AI is switched off, and waits while disabled', () => {
    const onStart = vi.fn();
    const { rerender } = render(<DictationMicButton {...mic} onStart={onStart} mode="LIVE" onModeChange={vi.fn()} off micSx={{ width: 44 }} />);
    const speak = screen.getByRole('button', { name: 'Speak' });
    expect(speak).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(speak);
    expect(onStart).toHaveBeenCalledTimes(1);
    rerender(<DictationMicButton {...mic} onStart={onStart} mode="LIVE" onModeChange={vi.fn()} disabled />);
    expect(screen.getByRole('button', { name: 'Speak' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Voice typing options' })).toBeDisabled();
  });
});
