import { describe, expect, it } from 'vitest';
import { videoPlayerDemos } from '../src/demos/utils/video-player';

/** The common video player demo the Tech portal's Package Documentation runs. */

const [demo] = videoPlayerDemos;
type Mock = typeof demo.mock;
const run = (mock: Mock) => (demo.compute as (m: Mock) => Record<string, unknown>)(mock);

describe('video-player demo', () => {
  it('reads the caption file, shows the line at 2.5 s, and picks Hindi for a Hindi UI', () => {
    const out = run(demo.mock);
    expect(out.onScreen).toBe('Welcome to Duncit');
    expect(out.time).toBe('0:02 / 1:35');
    expect(out.keyAction).toBe('forward');
    expect(out.afterForward).toBe(7.5);
    expect(out.afterBack).toBe(0);
    expect(out.speedButton).toBe(1.25);
    expect(out.captions).toBe('hi');
    expect(out.captionsLabelKey).toBe('mweb.tutorials.captionsHi');
    expect(out.captionsAfterCcTap).toBe('off');
    expect(out.onScreenForPlayer).toEqual({ available: ['en'], choice: 'off', line: null });
    expect(out.playlist).toMatchObject({ index: 1, done: 1, remaining: 2, nextId: 'host', prevId: 'intro' });
  });

  it('treats a junk saved choice as none, and with no ready track offers nothing', () => {
    const out = run({ ...demo.mock, preferred: 'klingon', available: [], uiLanguage: 'en-IN' });
    expect(out.captions).toBe('off');
    expect(out.captionsAfterCcTap).toBe('off');
    expect(out.onScreenForPlayer).toEqual({ available: ['en'], choice: 'en', line: 'Welcome to Duncit' });
  });

  it('shows no line where no cue is on screen', () => {
    const out = run({ ...demo.mock, position: 10, preferred: 'en' });
    expect(out.onScreen).toBeNull();
    expect(out.onScreenForPlayer).toEqual({ available: ['en'], choice: 'en', line: null });
  });
});
