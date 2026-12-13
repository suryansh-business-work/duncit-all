// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../../../lib/__tests__/apps-fixtures';
import { CAPTION_PREF_KEY, createCaptions } from '../captions';
import type { CaptionTrack } from '../dom';

const en: CaptionTrack = { language: 'en', cues: [{ start_ms: 0, end_ms: 1000, text: 'Hello' }, { start_ms: 2000, end_ms: 3000, text: 'Book a slot' }] };
const hi: CaptionTrack = { language: 'hi', cues: [{ start_ms: 0, end_ms: 1000, text: 'नमस्ते' }] };

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  document.documentElement.lang = '';
  document.body.innerHTML = '';
});

const items = (captions: ReturnType<typeof createCaptions>) => [...captions.menu.root.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];

describe('captions', () => {
  it('stays out of sight until a video has subtitles', () => {
    const captions = createCaptions(copy.player);
    expect(captions.menu.root.hidden).toBe(true);
    captions.setTracks([{ language: 'en', cues: [] }]);
    expect(captions.menu.root.hidden).toBe(true);
    captions.render(500);
    expect(captions.overlay.hidden).toBe(true);
    captions.toggle();
    expect(captions.choice()).toBe('off');
  });

  it('opens in the page\'s language, offers English, Hindi and off, and shows the line on screen', () => {
    document.documentElement.lang = 'hi-IN';
    const captions = createCaptions(copy.player);
    captions.setTracks([en, hi]);
    expect(captions.menu.root.hidden).toBe(false);
    expect(items(captions).map((item) => item.textContent)).toEqual(['English', 'हिन्दी', 'Off']);
    expect(captions.choice()).toBe('hi');
    captions.render(500);
    expect(captions.overlay.textContent).toBe('नमस्ते');
    expect(captions.overlay.hidden).toBe(false);
    expect(captions.overlay.getAttribute('aria-live')).toBe('polite');
    captions.render(600);
    captions.render(1500);
    expect(captions.overlay.hidden).toBe(true);
  });

  it('shows none for a page in a language it has no track in, until picked; the pick is remembered', () => {
    document.documentElement.lang = 'fr';
    const captions = createCaptions(copy.player);
    captions.setTracks([hi, en]);
    expect(captions.choice()).toBe('off');
    items(captions)[1].click();
    expect(captions.choice()).toBe('en');
    expect(localStorage.getItem(CAPTION_PREF_KEY)).toBe('en');
    captions.render(2500);
    expect(captions.overlay.textContent).toBe('Book a slot');
    const next = createCaptions(copy.player);
    next.setTracks([en, hi]);
    expect(next.choice()).toBe('en');
  });

  it('opens in English on a page with no language, and toggles off and on again from the keyboard', () => {
    const captions = createCaptions(copy.player);
    captions.setTracks([en]);
    expect(captions.choice()).toBe('en');
    captions.toggle();
    expect(captions.choice()).toBe('off');
    captions.toggle();
    expect(captions.choice()).toBe('en');
    captions.toggle();
    expect(localStorage.getItem(CAPTION_PREF_KEY)).toBe('off');
    const again = createCaptions(copy.player);
    again.setTracks([en]);
    expect(again.choice()).toBe('off');
  });

  it('ignores a stored value it does not know, and keeps working when storage is refused', () => {
    localStorage.setItem(CAPTION_PREF_KEY, 'fr');
    document.documentElement.lang = 'en';
    const captions = createCaptions(copy.player);
    captions.setTracks([en]);
    expect(captions.choice()).toBe('en');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    captions.setTracks([en]);
    captions.toggle();
    expect(captions.choice()).toBe('off');
    expect(warn).toHaveBeenCalledWith('caption preference unavailable', expect.any(Error));
    expect(warn).toHaveBeenCalledWith('caption preference not kept', expect.any(Error));
  });
});
