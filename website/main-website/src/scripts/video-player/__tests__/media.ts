/** jsdom has no media playback: a video element made to behave like one, under the test's control. */
import { vi } from 'vitest';

export interface FakeMedia {
  setDuration: (seconds: number) => void;
  setBuffered: (ranges: [number, number][]) => void;
  play: ReturnType<typeof vi.fn>;
}

export function fakeMedia(video: HTMLVideoElement, options: { duration?: number; playRejects?: boolean } = {}): FakeMedia {
  let duration = options.duration ?? Number.NaN;
  let paused = true;
  let time = 0;
  let ranges: [number, number][] = [];
  const play = vi.fn(() => {
    if (options.playRejects) return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    paused = false;
    video.dispatchEvent(new Event('play'));
    return Promise.resolve();
  });
  Object.defineProperties(video, {
    duration: { configurable: true, get: () => duration },
    paused: { configurable: true, get: () => paused },
    currentTime: {
      configurable: true,
      get: () => time,
      set: (value: number) => {
        time = value;
        video.dispatchEvent(new Event('timeupdate'));
      },
    },
    buffered: { configurable: true, get: () => ({ length: ranges.length, start: (index: number) => ranges[index][0], end: (index: number) => ranges[index][1] }) },
    play: { configurable: true, value: play },
    pause: {
      configurable: true,
      value: () => {
        paused = true;
        video.dispatchEvent(new Event('pause'));
      },
    },
  });
  return {
    setDuration: (seconds) => {
      duration = seconds;
      video.dispatchEvent(new Event('durationchange'));
    },
    setBuffered: (next) => {
      ranges = next;
      video.dispatchEvent(new Event('progress'));
    },
    play,
  };
}
