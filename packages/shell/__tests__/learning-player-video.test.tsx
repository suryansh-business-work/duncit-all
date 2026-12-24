/**
 * The Learning player's `<video>` hook: play / pause, the playhead (one state
 * update per animation frame), seeking, the buffer, the saved place across a
 * new source, and the speed, pitch and volume put back on every file.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { bufferedEnd, useLearningVideo } from '../src/learning-player/useLearningVideo';
import { setReadOnly } from './helpers/learningApollo';
import { defineProp, quietLogs, timeRanges } from './helpers/learningHooks';

type Args = Parameters<typeof useLearningVideo>[0];

let hook!: ReturnType<typeof useLearningVideo>;

function Harness(args: Args) {
  hook = useLearningVideo(args);
  return <video ref={hook.ref} data-testid="video" {...hook.handlers} />;
}

const mount = (over: Partial<Args> = {}) => {
  const args: Args = { rate: 1, preservePitch: true, volume: 1, muted: false, onPlay: vi.fn(), onTime: vi.fn(), onEnded: vi.fn(), ...over };
  const view = render(<Harness {...args} />);
  return {
    video: screen.getByTestId<HTMLVideoElement>('video'),
    rerender: (next: Partial<Args>) => view.rerender(<Harness {...args} {...next} />),
    unmount: view.unmount,
  };
};

/** The browser has read the file: it is `seconds` long. */
const loaded = (video: HTMLVideoElement, seconds: number) => {
  defineProp(video, 'duration', seconds);
  fireEvent.loadedMetadata(video);
};

let play: MockInstance<HTMLMediaElement['play']>;
let pause: MockInstance<HTMLMediaElement['pause']>;
let load: MockInstance<HTMLMediaElement['load']>;

beforeEach(() => {
  play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useLearningVideo — speed, pitch and volume', () => {
  it('puts the speed, pitch, volume and mute on the element, and again when they change', () => {
    const { video, rerender } = mount({ rate: 1.5, preservePitch: false, volume: 0.4, muted: true });
    expect(video.playbackRate).toBe(1.5);
    expect(video.defaultPlaybackRate).toBe(1.5);
    expect(video.preservesPitch).toBe(false);
    expect(video.volume).toBe(0.4);
    expect(video.muted).toBe(true);

    rerender({ rate: 2, preservePitch: true, volume: 3, muted: false });

    expect(video.playbackRate).toBe(2);
    expect(video.preservesPitch).toBe(true);
    // The element stops at 100 %; the audio graph adds the rest of a 300 % volume.
    expect(video.volume).toBe(1);
    expect(video.muted).toBe(false);
  });

  it('puts the speed back when a new file loads and the browser resets it', () => {
    const { video } = mount({ rate: 2 });
    video.playbackRate = 1;
    video.defaultPlaybackRate = 1;

    loaded(video, 100);

    expect(video.playbackRate).toBe(2);
    expect(video.defaultPlaybackRate).toBe(2);
  });
});

describe('useLearningVideo — play, pause and a failed file', () => {
  it('plays a paused video and pauses a playing one', () => {
    const { video } = mount();
    act(() => hook.toggle());
    expect(play).toHaveBeenCalledTimes(1);
    expect(pause).not.toHaveBeenCalled();

    setReadOnly(video, 'paused', false);
    act(() => hook.toggle());

    expect(pause).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('pauses on request', () => {
    mount();
    act(() => hook.pause());
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('keeps the Play button working when the browser refuses to start, and logs it quietly', async () => {
    const { debug } = quietLogs();
    play.mockRejectedValue(new DOMException('Autoplay refused', 'NotAllowedError'));
    mount();

    act(() => hook.toggle());

    await vi.waitFor(() => expect(debug).toHaveBeenCalledWith('LearningPage', 'play', { message: expect.stringContaining('Autoplay refused') }));
    expect(hook.failed).toBe(false);
  });

  it('marks the video failed on an error, and the next press loads the file again and plays it', () => {
    const { video } = mount();
    fireEvent.play(video);
    fireEvent.waiting(video);

    fireEvent.error(video);

    expect(hook.failed).toBe(true);
    expect(hook.playing).toBe(false);
    expect(hook.waiting).toBe(false);

    act(() => hook.toggle());

    expect(load).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
    expect(pause).not.toHaveBeenCalled();
    expect(hook.failed).toBe(false);
  });

  it('clears a failure when the file loads after all', () => {
    const { video } = mount();
    fireEvent.error(video);
    expect(hook.failed).toBe(true);

    loaded(video, 60);

    expect(hook.failed).toBe(false);
  });

  it('follows the element: waiting and playing, play and pause, the end, and playing again', () => {
    const onPlay = vi.fn();
    const onEnded = vi.fn();
    const { video } = mount({ onPlay, onEnded });

    fireEvent.waiting(video);
    expect(hook.waiting).toBe(true);
    fireEvent.playing(video);
    expect(hook.waiting).toBe(false);
    fireEvent.waiting(video);
    fireEvent.canPlay(video);
    expect(hook.waiting).toBe(false);

    fireEvent.play(video);
    expect(hook.playing).toBe(true);
    expect(onPlay).toHaveBeenCalledTimes(1);
    fireEvent.pause(video);
    expect(hook.playing).toBe(false);

    fireEvent.play(video);
    fireEvent.ended(video);
    expect(hook.playing).toBe(false);
    expect(hook.ended).toBe(true);
    expect(onEnded).toHaveBeenCalledTimes(1);

    fireEvent.play(video);
    expect(hook.ended).toBe(false);
  });
});

describe('useLearningVideo — seeking and the length', () => {
  it('seeks inside the video: kept to its length and to its start, and no longer "ended"', () => {
    const { video } = mount();
    loaded(video, 100);
    fireEvent.ended(video);
    expect(hook.ended).toBe(true);

    act(() => hook.seek(150));
    expect(video.currentTime).toBe(100);
    expect(hook.position).toBe(100);
    expect(hook.ended).toBe(false);

    act(() => hook.seek(-5));
    expect(video.currentTime).toBe(0);
    expect(hook.position).toBe(0);

    act(() => hook.seek(42.5));
    expect(video.currentTime).toBe(42.5);
    expect(hook.position).toBe(42.5);
  });

  it('seeks without an upper bound before the length is known', () => {
    const { video } = mount();
    act(() => hook.seek(30));
    expect(video.currentTime).toBe(30);
    expect(hook.position).toBe(30);
  });

  it('reads the length and how far it is loaded; a length that is not finite counts as 0', () => {
    const { video } = mount();
    video.currentTime = 5;
    defineProp(video, 'buffered', timeRanges([[0, 30]]));

    loaded(video, Number.POSITIVE_INFINITY);
    expect(hook.duration).toBe(0);
    expect(hook.buffered).toBe(30);

    loaded(video, 90);
    expect(hook.duration).toBe(90);
  });

  it('follows the download: the end of the loaded stretch the playhead is in', () => {
    const { video } = mount();
    video.currentTime = 12;
    defineProp(video, 'buffered', timeRanges([[0, 40]]));
    fireEvent.progress(video);
    expect(hook.buffered).toBe(40);

    defineProp(video, 'buffered', timeRanges([[50, 90]]));
    fireEvent.progress(video);
    expect(hook.buffered).toBe(0);
  });
});

describe('useLearningVideo — the place carried to a new source', () => {
  it('opens at startAt, paused, once the file is known', () => {
    const { video } = mount({ startAt: 25 });
    expect(hook.position).toBe(25);

    loaded(video, 100);

    expect(video.currentTime).toBe(25);
    expect(hook.position).toBe(25);
    expect(play).not.toHaveBeenCalled();
  });

  it('ignores a startAt that is not a positive second', () => {
    const { video } = mount({ startAt: -5 });
    expect(hook.position).toBe(0);

    loaded(video, 100);

    expect(video.currentTime).toBe(0);
    expect(play).not.toHaveBeenCalled();
  });

  it('carries the next file on from where this one is, playing when it was playing', () => {
    const { video } = mount();
    video.currentTime = 40;
    setReadOnly(video, 'paused', false);
    hook.keepPlace();
    video.currentTime = 0; // the browser forgets the playhead when it swaps the file

    loaded(video, 100);

    expect(video.currentTime).toBe(40);
    expect(hook.position).toBe(40);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('keeps a paused video paused on the next file', () => {
    const { video } = mount();
    video.currentTime = 40;
    hook.keepPlace();
    video.currentTime = 0;

    loaded(video, 100);

    expect(video.currentTime).toBe(40);
    expect(play).not.toHaveBeenCalled();
  });

  it('takes the second and the play state it is told, even the very start', () => {
    const { video } = mount();
    video.currentTime = 40;
    hook.keepPlace(0, true);

    loaded(video, 100);

    expect(video.currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('keeps the place inside a shorter file, and only once', () => {
    const { video } = mount();
    hook.keepPlace(90, false);

    loaded(video, 60);
    expect(video.currentTime).toBe(60);

    video.currentTime = 7;
    loaded(video, 60);
    expect(video.currentTime).toBe(7);
  });

  it('leaves the playhead alone when no place was kept', () => {
    const { video } = mount();
    video.currentTime = 9;

    loaded(video, 100);

    expect(video.currentTime).toBe(9);
    expect(play).not.toHaveBeenCalled();
  });
});

describe('useLearningVideo — the playhead', () => {
  it('updates the position once per animation frame, however many timeupdate events come', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => frames.push(callback)));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const onTime = vi.fn();
    const { video } = mount({ onTime });
    defineProp(video, 'duration', 100);

    [3, 4, 5].forEach((time) => {
      video.currentTime = time;
      fireEvent.timeUpdate(video);
    });

    expect(requestAnimationFrame).toHaveBeenCalledTimes(1);
    expect(onTime.mock.calls).toEqual([
      [3, 100],
      [4, 100],
      [5, 100],
    ]);
    expect(hook.position).toBe(0);

    act(() => frames[0]?.(0));
    expect(hook.position).toBe(5);

    video.currentTime = 6;
    fireEvent.timeUpdate(video);
    expect(requestAnimationFrame).toHaveBeenCalledTimes(2);
  });

  it('drops a frame that is still waiting when the player goes away', () => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 77));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const { video, unmount } = mount();
    video.currentTime = 2;
    fireEvent.timeUpdate(video);

    unmount();

    expect(cancelAnimationFrame).toHaveBeenCalledWith(77);
  });

  it('has no frame to cancel when none was asked for', () => {
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const { unmount } = mount();

    unmount();

    expect(cancelAnimationFrame).not.toHaveBeenCalled();
  });
});

describe('bufferedEnd', () => {
  const at = (currentTime: number, pairs: readonly (readonly [number, number])[]) => bufferedEnd({ buffered: timeRanges(pairs), currentTime });

  it('is the end of the loaded stretch the playhead is in', () => {
    expect(
      at(30, [
        [0, 10],
        [20, 60],
      ]),
    ).toBe(60);
  });

  it('counts a stretch that starts within a tenth of a second ahead of the playhead', () => {
    expect(at(10, [[10.05, 20]])).toBe(20);
    expect(at(10, [[10.2, 20]])).toBe(0);
  });

  it('is 0 with nothing loaded, or with the playhead past every stretch', () => {
    expect(at(5, [])).toBe(0);
    expect(at(11, [[0, 10]])).toBe(0);
  });
});
