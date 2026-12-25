/** What the player remembers: reading saved preferences back, and keeping them in localStorage. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEARNING_LOGGER, LEARNING_LOG_PAGE } from '../src/learning-player/learning';
import { DEFAULT_AUDIO } from '../src/learning-player/learningAudio';
import { DEFAULT_PREFS, LEARNING_PREFS_KEY, QUALITY_AUTO, loadPrefs, savePrefs, toPrefs, type LearningPrefs } from '../src/learning-player/learningPrefs';
import { DEFAULT_CAPTION_STYLE } from '../src/learning-player/learningStyle';

const everything: LearningPrefs = {
  volume: 2,
  muted: true,
  rate: 1.5,
  preservePitch: false,
  quality: '720p',
  language: 'hi',
  captions: 'off',
  captionStyle: { size: 'lg', color: 'yellow', background: 'solid', position: 'top' },
  audio: { eq: [1, 2, 3, 4, 5], voice: true, bass: false, treble: true, night: true, mono: false, lowCut: 100, highCut: 8000 },
  autoplayNext: false,
  theater: true,
  miniPlayer: false,
  pageShortcuts: false,
};

const PREF_KEYS = ['audio', 'autoplayNext', 'captionStyle', 'captions', 'language', 'miniPlayer', 'muted', 'pageShortcuts', 'preservePitch', 'quality', 'rate', 'theater', 'volume'];

/** A storage whose calls fail, as a browser's does when storage is blocked or full. */
const failingStorage = (failures: { read?: string; write?: string }): Storage =>
  ({
    getItem: () => {
      throw new Error(failures.read ?? 'no read failure');
    },
    setItem: () => {
      throw new Error(failures.write ?? 'no write failure');
    },
  }) as unknown as Storage;

/** A storage that holds one stored text under the preferences key. */
const storageHolding = (text: string | null): Storage => ({ getItem: (key: string) => (key === LEARNING_PREFS_KEY ? text : null) }) as unknown as Storage;

const realLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

const debug = vi.spyOn(LEARNING_LOGGER, 'debug');

beforeEach(() => {
  debug.mockImplementation(() => undefined);
  globalThis.localStorage.clear();
});

afterEach(() => {
  if (realLocalStorage) Object.defineProperty(globalThis, 'localStorage', realLocalStorage);
  else Reflect.deleteProperty(globalThis, 'localStorage');
  debug.mockReset();
  globalThis.localStorage.clear();
});

describe('toPrefs', () => {
  it('has the documented defaults', () => {
    expect(DEFAULT_PREFS).toEqual({
      volume: 1,
      muted: false,
      rate: 1,
      preservePitch: true,
      quality: QUALITY_AUTO,
      language: null,
      captions: null,
      captionStyle: DEFAULT_CAPTION_STYLE,
      audio: DEFAULT_AUDIO,
      autoplayNext: true,
      theater: false,
      miniPlayer: true,
      pageShortcuts: true,
    });
  });

  it('reads complete saved preferences back unchanged', () => {
    expect(toPrefs(everything)).toEqual(everything);
  });

  it.each([[null], [undefined], ['text'], [12], [[]], [{}]])('uses the defaults for %j', (value) => {
    expect(toPrefs(value)).toEqual(DEFAULT_PREFS);
  });

  it('keeps the volume from silence to 300 %, and falls back for anything else', () => {
    expect(toPrefs({ volume: 0 }).volume).toBe(0);
    expect(toPrefs({ volume: 2.5 }).volume).toBe(2.5);
    expect(toPrefs({ volume: 5 }).volume).toBe(3);
    expect(toPrefs({ volume: -1 }).volume).toBe(0);
    expect(toPrefs({ volume: Number.NaN }).volume).toBe(1);
    expect(toPrefs({ volume: Number.POSITIVE_INFINITY }).volume).toBe(1);
    expect(toPrefs({ volume: '2' }).volume).toBe(1);
  });

  it('keeps the speed in range, and falls back for a non-number', () => {
    expect(toPrefs({ rate: 1.5 }).rate).toBe(1.5);
    expect(toPrefs({ rate: 10 }).rate).toBe(4);
    expect(toPrefs({ rate: 0.1 }).rate).toBe(0.25);
    expect(toPrefs({ rate: Number.NaN }).rate).toBe(1);
    expect(toPrefs({ rate: '2' }).rate).toBe(1);
  });

  it('keeps a quality label, and falls back to Auto for an empty or non-text one', () => {
    expect(toPrefs({ quality: '480p' }).quality).toBe('480p');
    expect(toPrefs({ quality: '' }).quality).toBe(QUALITY_AUTO);
    expect(toPrefs({ quality: 720 }).quality).toBe(QUALITY_AUTO);
    expect(QUALITY_AUTO).toBe('auto');
  });

  it('keeps a known language and subtitle choice, and drops an unknown one', () => {
    expect(toPrefs({ language: 'en', captions: 'hi' })).toMatchObject({ language: 'en', captions: 'hi' });
    expect(toPrefs({ captions: 'off' }).captions).toBe('off');
    expect(toPrefs({ language: 'fr', captions: 'fr' })).toMatchObject({ language: null, captions: null });
    expect(toPrefs({ language: 5, captions: 5 })).toMatchObject({ language: null, captions: null });
  });

  it('turns a switch only from a real boolean, else keeps its default', () => {
    expect(toPrefs({ muted: true, preservePitch: false, autoplayNext: false, theater: true, miniPlayer: false })).toMatchObject({
      muted: true,
      preservePitch: false,
      autoplayNext: false,
      theater: true,
      miniPlayer: false,
    });
    expect(toPrefs({ muted: 'yes', preservePitch: 0, autoplayNext: 'no', theater: 1, miniPlayer: null })).toMatchObject({
      muted: false,
      preservePitch: true,
      autoplayNext: true,
      theater: false,
      miniPlayer: true,
      pageShortcuts: true,
    });
  });

  it('reads the subtitle style and the sound settings through their own rules', () => {
    expect(toPrefs({ captionStyle: { size: 'xl', color: 'pink' } }).captionStyle).toEqual({ ...DEFAULT_CAPTION_STYLE, size: 'xl' });
    expect(toPrefs({ audio: { mono: true, lowCut: 9999 } }).audio).toEqual({ ...DEFAULT_AUDIO, mono: true, lowCut: 400 });
    expect(toPrefs({ captionStyle: 'bold', audio: 'loud' })).toMatchObject({ captionStyle: DEFAULT_CAPTION_STYLE, audio: DEFAULT_AUDIO });
  });

  it('drops the picture filters, which start fresh on each video', () => {
    const read = toPrefs({ ...everything, zoom: 250, flipH: true, rotate: 90, brightness: 130, picture: { zoom: 250 } });
    expect(Object.keys(read).sort()).toEqual(PREF_KEYS);
    expect(read).toEqual(everything);
  });
});

describe('loadPrefs and savePrefs', () => {
  it('gives the defaults when nothing was saved', () => {
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
  });

  it('keeps preferences in localStorage under the player key, and reads them back', () => {
    savePrefs(everything);
    const raw = globalThis.localStorage.getItem(LEARNING_PREFS_KEY);
    expect(LEARNING_PREFS_KEY).toBe('duncit.learning.player.v1');
    expect(JSON.parse(raw ?? 'null')).toEqual(everything);
    expect(loadPrefs()).toEqual(everything);
  });

  it('saves nothing about the picture', () => {
    savePrefs(everything);
    expect(Object.keys(JSON.parse(globalThis.localStorage.getItem(LEARNING_PREFS_KEY) ?? '{}')).sort()).toEqual(PREF_KEYS);
    expect(globalThis.localStorage.getItem(LEARNING_PREFS_KEY)).not.toMatch(/zoom|flip|rotate|brightness|contrast|saturation/);
  });

  it('reads and writes a storage it is given instead of localStorage', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) } as unknown as Storage;
    savePrefs({ ...DEFAULT_PREFS, volume: 0.4 }, storage);
    expect(store.has(LEARNING_PREFS_KEY)).toBe(true);
    expect(globalThis.localStorage.getItem(LEARNING_PREFS_KEY)).toBeNull();
    expect(loadPrefs(storage).volume).toBe(0.4);
  });

  it('fills what a saved record from an older version lacks, and mends what is wrong', () => {
    globalThis.localStorage.setItem(LEARNING_PREFS_KEY, JSON.stringify({ volume: 9, muted: 'x', theater: true }));
    expect(loadPrefs()).toEqual({ ...DEFAULT_PREFS, volume: 3, theater: true });
  });

  it.each([[''], ['null'], ['42'], ['"text"'], ['[]']])('gives the defaults for the stored text %j without a log row', (text) => {
    expect(loadPrefs(storageHolding(text))).toEqual(DEFAULT_PREFS);
    expect(debug).not.toHaveBeenCalled();
  });

  it('gives the defaults, and logs why, for corrupt JSON', () => {
    expect(loadPrefs(storageHolding('{not json'))).toBe(DEFAULT_PREFS);
    expect(debug).toHaveBeenCalledTimes(1);
    expect(debug).toHaveBeenCalledWith(LEARNING_LOG_PAGE, 'prefsRead', { message: expect.any(String) });
  });

  it('gives the defaults, and logs why, when reading throws', () => {
    expect(loadPrefs(failingStorage({ read: 'denied' }))).toBe(DEFAULT_PREFS);
    expect(debug).toHaveBeenCalledWith(LEARNING_LOG_PAGE, 'prefsRead', { message: 'denied' });
  });

  it('does not throw, and logs why, when writing fails', () => {
    expect(() => savePrefs(everything, failingStorage({ write: 'quota' }))).not.toThrow();
    expect(debug).toHaveBeenCalledTimes(1);
    expect(debug).toHaveBeenCalledWith(LEARNING_LOG_PAGE, 'prefsWrite', { message: 'quota' });
  });

  it('forgets quietly with no storage at all', () => {
    expect(loadPrefs(null)).toEqual(DEFAULT_PREFS);
    expect(() => savePrefs(everything, null)).not.toThrow();
    expect(debug).not.toHaveBeenCalled();
  });
});

describe('a browser that blocks storage', () => {
  it('gives the defaults, and logs why, when reaching localStorage throws', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get: () => {
        throw new Error('blocked');
      },
    });
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
    expect(debug).toHaveBeenCalledWith(LEARNING_LOG_PAGE, 'prefsStorage', { message: 'blocked' });
    expect(() => savePrefs(everything)).not.toThrow();
    expect(debug).toHaveBeenCalledTimes(2);
  });

  it('gives the defaults when there is no localStorage', () => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: undefined });
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
    expect(() => savePrefs(everything)).not.toThrow();
    expect(debug).not.toHaveBeenCalled();
  });
});
