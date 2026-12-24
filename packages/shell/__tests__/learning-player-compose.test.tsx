/**
 * `useLearningPlayer`, the hook that puts the player together: where a video
 * opens (and the one-time "Continuing from" toast), the subtitle the viewer
 * picks and the theater switch, the up-next card that waits for the end of the
 * video, and the sleep timer that stops playback (and holds that card back).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent } from '@testing-library/react';
import { LEARNING_PREFS_KEY } from '../src/learning-player/learningPrefs';
import type { LearningVideo } from '../src/learning-player/types';
import { defineProp, quietLogs } from './helpers/learningHooks';
import { learning, mountPlayer, player, progress, stubMedia } from './helpers/learningPlayerHarness';

let media: ReturnType<typeof stubMedia>;

beforeEach(() => {
  localStorage.clear();
  quietLogs();
  media = stubMedia();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

const savedPrefs = (): unknown => JSON.parse(localStorage.getItem(LEARNING_PREFS_KEY) ?? '{}');

describe('useLearningPlayer — where the video opens', () => {
  it('says once where it opened, and Start over takes the viewer back to the beginning', async () => {
    const { video } = await mountPlayer({ props: { learning: learning({ my_progress: progress({ position_sec: 40 }) }) } });

    expect(player().toast.message?.text).toBe('Continuing from 0:40');
    expect(player().toast.message?.action?.label).toBe('Start over');
    expect(player().video.position).toBe(40);

    defineProp(video(), 'duration', 100);
    fireEvent.loadedMetadata(video());
    expect(video().currentTime).toBe(40);

    act(() => {
      player().toast.message?.action?.run();
    });
    expect(video().currentTime).toBe(0);
    expect(player().video.position).toBe(0);
  });

  it('does not say it again once dismissed, even when the file loads and the player is rebuilt around it', async () => {
    const { video } = await mountPlayer({ props: { learning: learning({ my_progress: progress() }) } });
    act(() => {
      player().toast.dismiss();
    });
    expect(player().toast.message).toBeNull();

    defineProp(video(), 'duration', 100);
    fireEvent.loadedMetadata(video());

    expect(player().toast.message).toBeNull();
  });

  it.each<[string, Partial<LearningVideo>]>([
    ['has not watched it yet', {}],
    ['finished it', { my_progress: progress({ completed: true }) }],
    ['stopped in the first seconds', { my_progress: progress({ position_sec: 3 }) }],
    ['stopped in the last seconds', { my_progress: progress({ position_sec: 95 }) }],
  ])('opens at the start and says nothing when the viewer %s', async (_name, over) => {
    await mountPlayer({ props: { learning: learning(over) } });

    expect(player().toast.message).toBeNull();
    expect(player().video.position).toBe(0);
  });

  it('opens at the time in a shared link over where the viewer left off, and says nothing', async () => {
    await mountPlayer({ props: { learning: learning({ my_progress: progress({ position_sec: 40 }) }), startAt: 30 } });

    expect(player().video.position).toBe(30);
    expect(player().toast.message).toBeNull();
  });

  it('shows the check mark at once for a video the viewer already finished', async () => {
    await mountPlayer({ props: { learning: learning({ my_progress: progress({ completed: true }) }) } });
    expect(player().heartbeat.completed).toBe(true);
  });

  it('has no check mark for a video the viewer has not finished', async () => {
    await mountPlayer({ props: { learning: learning({ my_progress: progress() }) } });
    expect(player().heartbeat.completed).toBe(false);
  });
});

describe('useLearningPlayer — subtitles and theater', () => {
  it('shows the subtitle in the viewer\'s language until they pick one, then keeps their pick for next time', async () => {
    await mountPlayer();
    expect(player().captions.choice).toBe('en');

    act(() => {
      player().chooseCaptions('hi');
    });

    expect(player().captions.choice).toBe('hi');
    expect(savedPrefs()).toMatchObject({ captions: 'hi' });
  });

  it('starts from the pick saved last time, even when that was off', async () => {
    localStorage.setItem(LEARNING_PREFS_KEY, JSON.stringify({ captions: 'off' }));

    await mountPlayer();

    expect(player().captions.choice).toBe('off');
    expect(player().captions.line).toBeNull();
  });

  it('turns theater on and off for itself when the page does not control it', async () => {
    const { frame } = await mountPlayer();
    expect(player().theater).toBe(false);

    fireEvent.keyDown(frame, { key: 't' });
    expect(player().theater).toBe(true);
    expect(savedPrefs()).toMatchObject({ theater: true });

    fireEvent.keyDown(frame, { key: 't' });
    expect(player().theater).toBe(false);
  });

  it('leaves theater to the page when the page controls it, and tells the page what the viewer asked for', async () => {
    const onTheater = vi.fn();
    const { frame } = await mountPlayer({ props: { theater: true, onTheater } });
    expect(player().theater).toBe(true);

    fireEvent.keyDown(frame, { key: 't' });

    expect(onTheater).toHaveBeenCalledWith(false);
    expect(player().theater).toBe(true);
  });
});

describe('useLearningPlayer — the up-next card', () => {
  it('opens only when the video has ended, and the viewer can put it away', async () => {
    const { video, fns } = await mountPlayer({ props: { onNext: vi.fn() } });
    expect(player().upNext.open).toBe(false);

    fireEvent.ended(video());
    expect(fns.onEnded).toHaveBeenCalledTimes(1);
    expect(player().upNext.open).toBe(true);
    expect(player().toast.message).toBeNull();

    act(() => {
      player().upNext.cancel();
    });
    expect(player().upNext.open).toBe(false);
  });

  it('opens again after the viewer plays the video once more and it ends again', async () => {
    const { video } = await mountPlayer({ props: { onNext: vi.fn() } });
    fireEvent.ended(video());
    act(() => {
      player().upNext.cancel();
    });

    fireEvent.play(video());
    fireEvent.ended(video());

    expect(player().upNext.open).toBe(true);
  });

  it('never opens when there is no next video', async () => {
    const { video, fns } = await mountPlayer();

    fireEvent.ended(video());

    expect(fns.onEnded).toHaveBeenCalledTimes(1);
    expect(player().upNext.open).toBe(false);
  });
});

describe('useLearningPlayer — the sleep timer', () => {
  it('stops at the end of the video when it is set to the end, and holds the up-next card back for it', async () => {
    const { video, fns } = await mountPlayer({ props: { onNext: vi.fn() } });
    act(() => {
      player().sleep.choose('end');
    });
    expect(player().sleep.mode).toBe('end');

    fireEvent.ended(video());

    expect(fns.onEnded).toHaveBeenCalledTimes(1);
    expect(player().sleep.mode).toBe('off');
    expect(player().upNext.open).toBe(false);
    expect(player().toast.message?.text).toBe('Sleep timer: playback stopped.');

    fireEvent.play(video());
    fireEvent.ended(video());
    expect(player().upNext.open).toBe(true);
  });

  it('pauses the video and says so when a timed sleep runs out', async () => {
    await mountPlayer();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });

    act(() => {
      player().sleep.choose(5);
    });
    act(() => {
      vi.advanceTimersByTime(4 * 60_000);
    });
    expect(media.pause).not.toHaveBeenCalled();
    expect(player().sleep.mode).toBe(5);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(media.pause).toHaveBeenCalledTimes(1);
    expect(player().sleep.mode).toBe('off');
    expect(player().toast.message?.text).toBe('Sleep timer: playback stopped.');
  });
});
