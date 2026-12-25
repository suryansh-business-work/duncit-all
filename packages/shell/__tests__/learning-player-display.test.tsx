/**
 * Full screen and picture-in-picture (the frame goes full screen so the controls
 * stay; the video goes picture-in-picture), and the floating mini player that
 * takes over once the player has scrolled out of view.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { MINI_THRESHOLDS } from '../src/learning-player/learningMini';
import { useLearningDisplay } from '../src/learning-player/useLearningDisplay';
import { useLearningMiniPlayer } from '../src/learning-player/useLearningMiniPlayer';
import { dispatch, quietLogs } from './helpers/learningHooks';

const DOCUMENT_PROPS = ['fullscreenElement', 'pictureInPictureElement', 'pictureInPictureEnabled', 'exitFullscreen', 'exitPictureInPicture'];
const setDocument = (name: string, value: unknown) => Object.defineProperty(document, name, { configurable: true, value });

afterEach(() => {
  DOCUMENT_PROPS.forEach((name) => Reflect.deleteProperty(document, name));
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useLearningDisplay', () => {
  const mount = ({ noFrame = false, noVideo = false } = {}) => {
    const frame = document.createElement('div');
    const video = document.createElement('video');
    const onFailed = vi.fn();
    const frameRef = { current: noFrame ? null : frame };
    const videoRef = { current: noVideo ? null : video };
    const view = renderHook(() => useLearningDisplay({ frameRef, videoRef, onFailed }));
    return { frame, video, onFailed, ...view };
  };
  const toggle = (action: () => Promise<void>) =>
    act(async () => {
      await action();
    });

  it('is full screen only while its own frame is the full-screen element', () => {
    const { frame, result } = mount();
    expect(result.current.fullscreen).toBe(false);

    setDocument('fullscreenElement', frame);
    act(() => {
      dispatch(document, 'fullscreenchange');
    });
    expect(result.current.fullscreen).toBe(true);

    setDocument('fullscreenElement', document.createElement('section'));
    act(() => {
      dispatch(document, 'fullscreenchange');
    });
    expect(result.current.fullscreen).toBe(false);

    setDocument('fullscreenElement', null);
    act(() => {
      dispatch(document, 'fullscreenchange');
    });
    expect(result.current.fullscreen).toBe(false);
  });

  it('stops listening for full-screen changes when it goes away', () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const { unmount } = mount();

    unmount();

    expect(remove).toHaveBeenCalledWith('fullscreenchange', expect.any(Function));
  });

  it('follows the video into and out of picture-in-picture', () => {
    const { video, result } = mount();
    expect(result.current.pip).toBe(false);

    act(() => {
      dispatch(video, 'enterpictureinpicture');
    });
    expect(result.current.pip).toBe(true);

    act(() => {
      dispatch(video, 'leavepictureinpicture');
    });
    expect(result.current.pip).toBe(false);
  });

  it('has no picture-in-picture to follow before a <video> is on the page', () => {
    const { video, result } = mount({ noVideo: true });

    act(() => {
      dispatch(video, 'enterpictureinpicture');
    });

    expect(result.current.pip).toBe(false);
  });

  it('offers picture-in-picture only where the browser enables it', () => {
    expect(mount().result.current.pipSupported).toBe(false);

    setDocument('pictureInPictureEnabled', false);
    expect(mount().result.current.pipSupported).toBe(false);

    setDocument('pictureInPictureEnabled', true);
    expect(mount().result.current.pipSupported).toBe(true);
  });

  it('puts the frame, not the bare video, in full screen, and leaves full screen when already in it', async () => {
    const { frame, result, onFailed } = mount();
    const request = vi.fn(() => Promise.resolve());
    Object.assign(frame, { requestFullscreen: request });

    await toggle(result.current.toggleFullscreen);
    expect(request).toHaveBeenCalledTimes(1);

    const exit = vi.fn(() => Promise.resolve());
    setDocument('exitFullscreen', exit);
    setDocument('fullscreenElement', frame);
    await toggle(result.current.toggleFullscreen);

    expect(exit).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(1);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it("falls back to the video's own full screen (iPhone) when the frame cannot go full screen", async () => {
    const { video, result, onFailed } = mount();
    const enter = vi.fn();
    Object.assign(video, { webkitEnterFullscreen: enter });

    await toggle(result.current.toggleFullscreen);

    expect(enter).toHaveBeenCalledTimes(1);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('does nothing, and does not complain, where no full screen exists at all', async () => {
    const { result, onFailed } = mount({ noFrame: true });

    await toggle(result.current.toggleFullscreen);

    expect(onFailed).not.toHaveBeenCalled();
  });

  it('logs a refused full screen and says so', async () => {
    const { warn } = quietLogs();
    const { frame, result, onFailed } = mount();
    Object.assign(frame, { requestFullscreen: vi.fn(() => Promise.reject(new Error('Denied by the browser'))) });

    await toggle(result.current.toggleFullscreen);

    expect(warn).toHaveBeenCalledWith('LearningPage', 'fullscreen', { message: 'Denied by the browser' });
    expect(onFailed).toHaveBeenCalledWith('fullscreen');
  });

  it('moves the video to picture-in-picture, and back when it is already there', async () => {
    const { video, result, onFailed } = mount();
    const request = vi.fn(() => Promise.resolve());
    Object.assign(video, { requestPictureInPicture: request });

    await toggle(result.current.togglePip);
    expect(request).toHaveBeenCalledTimes(1);

    const exit = vi.fn(() => Promise.resolve());
    setDocument('exitPictureInPicture', exit);
    setDocument('pictureInPictureElement', video);
    await toggle(result.current.togglePip);

    expect(exit).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(1);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it('logs a refused picture-in-picture and says so', async () => {
    const { warn } = quietLogs();
    const { video, result, onFailed } = mount();
    Object.assign(video, { requestPictureInPicture: vi.fn(() => Promise.reject(new Error('Not allowed here'))) });

    await toggle(result.current.togglePip);

    expect(warn).toHaveBeenCalledWith('LearningPage', 'pip', { message: 'Not allowed here' });
    expect(onFailed).toHaveBeenCalledWith('pip');
  });

  it('does nothing for picture-in-picture before a <video> is on the page', async () => {
    const { result, onFailed } = mount({ noVideo: true });

    await toggle(result.current.togglePip);

    expect(onFailed).not.toHaveBeenCalled();
  });
});

class FakeObserver {
  static last: FakeObserver | null = null;
  readonly observe = vi.fn();
  readonly disconnect = vi.fn();

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    FakeObserver.last = this;
  }

  /** The browser reports how much of the player is on screen. */
  emit(...entries: Partial<IntersectionObserverEntry>[]) {
    this.callback(entries as IntersectionObserverEntry[], this as unknown as IntersectionObserver);
  }
}

const IN_VIEW = { isIntersecting: true, intersectionRatio: 0.8 };
const MOSTLY_OUT = { isIntersecting: true, intersectionRatio: 0.1 };
const GONE = { isIntersecting: false, intersectionRatio: 0 };

describe('useLearningMiniPlayer', () => {
  type State = { videoId: string; playing: boolean; ended: boolean; enabled: boolean; suspended: boolean };
  let videos = 0;

  const mount = (state: Partial<State> = {}, hasPlace = true) => {
    const place = document.createElement('div');
    const placeRef = { current: hasPlace ? place : null };
    // Closing is remembered per video for the life of the page, so each test has its own.
    videos += 1;
    const initial: State = { videoId: `mini-${videos}`, playing: true, ended: false, enabled: true, suspended: false, ...state };
    const view = renderHook((props: State) => useLearningMiniPlayer(placeRef, props), { initialProps: initial });
    return { place, initial, ...view };
  };
  const report = (...entries: Partial<IntersectionObserverEntry>[]) =>
    act(() => {
      FakeObserver.last?.emit(...entries);
    });

  beforeEach(() => {
    FakeObserver.last = null;
    vi.stubGlobal('IntersectionObserver', FakeObserver);
  });

  it("watches the player's place on the page, and floats it once it has mostly scrolled away", () => {
    const { place, result } = mount();
    expect(FakeObserver.last?.observe).toHaveBeenCalledWith(place);
    expect(FakeObserver.last?.options).toEqual({ threshold: MINI_THRESHOLDS });
    expect(result.current.mini).toBe(false);

    report(IN_VIEW);
    expect(result.current.mini).toBe(false);
    report(MOSTLY_OUT);
    expect(result.current.mini).toBe(true);
    report(GONE);
    expect(result.current.mini).toBe(true);
    report(IN_VIEW);
    expect(result.current.mini).toBe(false);
  });

  it('floats only a playing video that the viewer allows, and that is not full screen or picture-in-picture', () => {
    const { initial, result, rerender } = mount();
    report(GONE);
    expect(result.current.mini).toBe(true);

    rerender({ ...initial, enabled: false });
    expect(result.current.mini).toBe(false);
    rerender({ ...initial, suspended: true });
    expect(result.current.mini).toBe(false);
    rerender(initial);
    expect(result.current.mini).toBe(true);
  });

  it('never floats a video paused on the page', () => {
    const { result } = mount({ playing: false });
    report(GONE);
    expect(result.current.mini).toBe(false);
  });

  it('keeps the small player when it is paused there, and drops it once the video ends', () => {
    const { initial, result, rerender } = mount();
    report(GONE);
    rerender({ ...initial, playing: false });
    expect(result.current.mini).toBe(true);

    rerender({ ...initial, playing: false, ended: true });
    expect(result.current.mini).toBe(false);
  });

  it('never brings a closed small player back for the same video, but does for another', () => {
    const first = mount();
    report(GONE);
    expect(first.result.current.mini).toBe(true);

    act(() => first.result.current.dismiss());
    expect(first.result.current.mini).toBe(false);
    report(IN_VIEW);
    report(GONE);
    expect(first.result.current.mini).toBe(false);
    first.unmount();

    const again = mount({ videoId: first.initial.videoId });
    report(GONE);
    expect(again.result.current.mini).toBe(false);
    again.unmount();

    const other = mount();
    report(GONE);
    expect(other.result.current.mini).toBe(true);
  });

  it('ignores a report with no entry', () => {
    const { result } = mount();
    report();
    expect(result.current.mini).toBe(false);
  });

  it('stops watching when it goes away', () => {
    const { unmount } = mount();
    const observer = FakeObserver.last;

    unmount();

    expect(observer?.disconnect).toHaveBeenCalledTimes(1);
  });

  it('watches nothing before the player has a place, or where the browser cannot watch', () => {
    mount({}, false);
    expect(FakeObserver.last).toBeNull();

    vi.stubGlobal('IntersectionObserver', undefined);
    const { result } = mount();
    expect(FakeObserver.last).toBeNull();
    expect(result.current.mini).toBe(false);
  });

  describe('back to the player', () => {
    const scrollSpy = (place: HTMLElement) => {
      const scrollIntoView = vi.fn();
      Object.assign(place, { scrollIntoView });
      return scrollIntoView;
    };

    it('scrolls the player to the middle, smoothly', () => {
      vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
      const { place, result } = mount();
      const scrollIntoView = scrollSpy(place);

      act(() => result.current.backToPlayer());

      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    });

    it('scrolls smoothly in a browser that cannot tell the motion preference', () => {
      vi.stubGlobal('matchMedia', undefined);
      const { place, result } = mount();
      const scrollIntoView = scrollSpy(place);

      act(() => result.current.backToPlayer());

      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    });

    it('jumps without animation for a viewer who asked for less motion', () => {
      const matchMedia = vi.fn(() => ({ matches: true }));
      vi.stubGlobal('matchMedia', matchMedia);
      const { place, result } = mount();
      const scrollIntoView = scrollSpy(place);

      act(() => result.current.backToPlayer());

      expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
    });

    it('has nowhere to scroll before the player has a place', () => {
      const { place, result } = mount({}, false);
      const scrollIntoView = scrollSpy(place);

      act(() => result.current.backToPlayer());

      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });
});
