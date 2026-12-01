import { describe, expect, it } from 'vitest';
import { WatchMeter } from './watch-meter';
import { WATCH_SHELL, isWatchShell, watchPath, watchSlugFromPath } from './watch-path';

describe('the address of a shared video', () => {
  it('names the video, with or without a trailing slash', () => {
    expect(watchSlugFromPath('/watch/pottery-sundays-1a2b3c4d')).toBe('pottery-sundays-1a2b3c4d');
    expect(watchSlugFromPath('/watch/video-1a2b3c4d/')).toBe('video-1a2b3c4d');
    expect(watchSlugFromPath(watchPath('a-1'))).toBe('a-1');
  });

  it('is nothing for an address the API could never have minted', () => {
    for (const path of ['/watch', '/watch/', '/watch/Pottery', '/watch/a--b', '/watch/-a', '/watch/a/b', '/blog/a', '/watch/%2e%2e']) {
      expect([path, watchSlugFromPath(path)]).toEqual([path, '']);
    }
  });

  it('is never the page every video is drawn by', () => {
    expect(watchSlugFromPath(WATCH_SHELL)).toBe('');
    expect([isWatchShell(WATCH_SHELL), isWatchShell(`${WATCH_SHELL}/`), isWatchShell('/watch/video-1a2b3c4d')]).toEqual([true, true, false]);
  });
});

describe('how long somebody watched', () => {
  const play = (meter: WatchMeter, ...seconds: number[]) => seconds.forEach((second) => meter.tick(second));

  it('is the time played, not the time on the clock', () => {
    const meter = new WatchMeter();
    expect(meter.figures).toEqual({ watched_ms: 0, furthest_ms: 0 });
    play(meter, 0, 0.5, 1, 1.5);
    expect(meter.figures).toEqual({ watched_ms: 1500, furthest_ms: 1500 });
  });

  it('counts nothing for a seek, forwards or back, and goes on from there', () => {
    const meter = new WatchMeter();
    play(meter, 0, 1, 9, 10, 2, 3);
    expect(meter.figures).toEqual({ watched_ms: 3000, furthest_ms: 10_000 });
  });

  it('does not take a seek to the end for having reached it', () => {
    const meter = new WatchMeter();
    play(meter, 0, 1, 30);
    expect(meter.figures).toEqual({ watched_ms: 1000, furthest_ms: 1000 });
  });

  it('counts a part again when it is played again, and the furthest once', () => {
    const meter = new WatchMeter();
    play(meter, 0, 1, 2, 0, 1, 2);
    expect(meter.figures).toEqual({ watched_ms: 4000, furthest_ms: 2000 });
  });

  it('counts nothing across a pause', () => {
    const meter = new WatchMeter();
    play(meter, 0, 1);
    meter.pause();
    play(meter, 2, 3);
    expect(meter.figures).toEqual({ watched_ms: 2000, furthest_ms: 3000 });
  });
});
