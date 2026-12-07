/**
 * Dictation: the wave moves right to left and stays between 0 and 1 whatever a
 * microphone reports, and each of the bar's three buttons finishes the way it says.
 */
import { describe, expect, it, vi } from 'vitest';
import { appendHeard, DICTATION_BARS, endDictation, levelFromDecibels, levelFromVolume, levelFromWave, pushLevel, silentLevels } from '../src/dictation';

describe('the wave', () => {
  it('starts flat, as wide as the bar', () => {
    expect(silentLevels()).toHaveLength(DICTATION_BARS);
    expect(silentLevels(3)).toEqual([0, 0, 0]);
  });

  it('takes the newest level on the right and lets the oldest go', () => {
    expect(pushLevel([0.1, 0.2, 0.3], 0.4, 3)).toEqual([0.2, 0.3, 0.4]);
    expect(pushLevel([], 0.5, 3)).toEqual([0.5]);
    expect(pushLevel(silentLevels(), 1)).toHaveLength(DICTATION_BARS);
  });

  it('keeps every level between 0 and 1, and a broken one flat', () => {
    expect(pushLevel([], 7, 2)).toEqual([1]);
    expect(pushLevel([], -1, 2)).toEqual([0]);
    expect(pushLevel([], Number.NaN, 2)).toEqual([0]);
  });
});

describe("loudness from a phone's speech recognizer", () => {
  it('is nothing at or below 0, full at 10, and nothing when the recognizer gives none', () => {
    expect(levelFromVolume(undefined)).toBe(0);
    expect(levelFromVolume(-2)).toBe(0);
    expect(levelFromVolume(0)).toBe(0);
    expect(levelFromVolume(5)).toBe(0.5);
    expect(levelFromVolume(10)).toBe(1);
    expect(levelFromVolume(12)).toBe(1);
  });
});

describe('loudness from the browser', () => {
  it('is nothing for silence and for no frame at all', () => {
    expect(levelFromWave([])).toBe(0);
    expect(levelFromWave(new Uint8Array(64).fill(128))).toBe(0);
  });

  it('grows with the swing of the wave, lifted for speech and capped at 1', () => {
    const quiet = Uint8Array.from({ length: 64 }, (_zero, index) => (index % 2 ? 136 : 120));
    expect(levelFromWave(quiet)).toBeCloseTo(0.25, 5);
    expect(levelFromWave(Uint8Array.from({ length: 64 }, (_zero, index) => (index % 2 ? 255 : 0)))).toBe(1);
  });
});

describe('loudness from a phone recorder', () => {
  it('is silence when not measured or far below the loudest', () => {
    expect(levelFromDecibels(undefined)).toBe(0);
    expect(levelFromDecibels(-160)).toBe(0);
    expect(levelFromDecibels(-50)).toBe(0);
  });

  it('rises to 1 at the loudest', () => {
    expect(levelFromDecibels(-25)).toBe(0.5);
    expect(levelFromDecibels(0)).toBe(1);
    expect(levelFromDecibels(3)).toBe(1);
  });
});

describe('finishing', () => {
  /** A chat box that holds its text the way React state does: a string, or a change to what it holds by then. */
  const box = (typed = '') => {
    const state = { text: typed };
    const setText = vi.fn((next: string | ((now: string) => string)) => {
      state.text = typeof next === 'function' ? next(state.text) : next;
    });
    return { typed, setText, send: vi.fn(), state };
  };
  /** A recognizer whose last words come when the test says, so the box can be used meanwhile. */
  const held = (heard?: string) => {
    let finish: (words: string | null) => void = () => undefined;
    const stop = vi.fn(() => new Promise<string | null>((resolve) => (finish = resolve)));
    return { voice: { stop, cancel: vi.fn(), heard }, finish: (words: string | null) => finish(words) };
  };

  it('cancel throws the sound away and reads nothing', async () => {
    const voice = { stop: vi.fn(), cancel: vi.fn() };
    const into = box('kal');
    expect(await endDictation('CANCEL', voice, into)).toBe(true);
    expect(voice.cancel).toHaveBeenCalledTimes(1);
    expect(voice.stop).not.toHaveBeenCalled();
    expect(into.setText).not.toHaveBeenCalled();
  });

  it('done with live words puts them after what is typed at once, before anything is read', async () => {
    const into = box('Show my');
    const { voice, finish } = held(' kal ke pods ');
    const ended = endDictation('KEEP', voice, into);
    expect(into.state.text).toBe('Show my kal ke pods');
    expect(voice.stop).toHaveBeenCalledTimes(1);
    finish('kal ke pods dikhao');
    expect(await ended).toBe(true);
    // Untouched meanwhile: the better words replace the live ones.
    expect(into.state.text).toBe('Show my kal ke pods dikhao');
    expect(into.send).not.toHaveBeenCalled();
    expect(voice.cancel).not.toHaveBeenCalled();
  });

  it('done with live words keeps an edit made while the words were being read', async () => {
    const into = box();
    const { voice, finish } = held('kal ke pod');
    const ended = endDictation('KEEP', voice, into);
    into.state.text = 'kal ke pods please';
    finish('kal ke pods');
    expect(await ended).toBe(true);
    expect(into.state.text).toBe('kal ke pods please');
  });

  it('done with live words keeps them when the read brings nothing back', async () => {
    const into = box('Show my');
    const { voice, finish } = held('pods');
    const ended = endDictation('KEEP', voice, into);
    finish(null);
    expect(await ended).toBe(true);
    expect(into.state.text).toBe('Show my pods');
  });

  it('done without live words reads behind an open box and adds the words after what it holds by then', async () => {
    const into = box('Show my');
    const { voice, finish } = held('   ');
    const ended = endDictation('KEEP', voice, into);
    expect(into.setText).not.toHaveBeenCalled();
    into.state.text = 'Show my upcoming ';
    finish('pods');
    expect(await ended).toBe(true);
    expect(into.state.text).toBe('Show my upcoming pods');
    expect(into.send).not.toHaveBeenCalled();
  });

  it('send without live words sends what is typed and said once read, and empties the untouched box', async () => {
    const into = box('Show my');
    const { voice, finish } = held();
    const ended = endDictation('SEND', voice, into);
    expect(into.send).not.toHaveBeenCalled();
    finish('pods');
    expect(await ended).toBe(true);
    expect(into.send).toHaveBeenCalledWith('Show my pods');
    expect(into.state.text).toBe('');
    // Emptied before sending, so a box that cannot send yet can put the words back.
    expect(into.setText.mock.invocationCallOrder[0]).toBeLessThan(into.send.mock.invocationCallOrder[0]);
  });

  it('send without live words leaves what was typed meanwhile in the box', async () => {
    const into = box('Show my');
    const { voice, finish } = held();
    const ended = endDictation('SEND', voice, into);
    into.state.text = 'and my orders';
    finish('pods');
    expect(await ended).toBe(true);
    expect(into.send).toHaveBeenCalledWith('Show my pods');
    expect(into.state.text).toBe('and my orders');
  });

  it('send with live words on screen sends them at once and throws the sound away, reading nothing', async () => {
    const into = box('Show my');
    const voice = { stop: vi.fn(), cancel: vi.fn(), heard: ' kal ke pods ' };
    expect(await endDictation('SEND', voice, into)).toBe(true);
    expect(into.send).toHaveBeenCalledWith('Show my kal ke pods');
    expect(into.setText).toHaveBeenCalledWith('');
    expect(into.setText.mock.invocationCallOrder[0]).toBeLessThan(into.send.mock.invocationCallOrder[0]);
    // Sent before the engine is let go, so nothing waits for it.
    expect(into.send.mock.invocationCallOrder[0]).toBeLessThan(voice.cancel.mock.invocationCallOrder[0]);
    expect(voice.stop).not.toHaveBeenCalled();
  });

  it('a failure to let go of the engine after sending is the caller’s to tell', async () => {
    const into = box();
    const voice = { stop: vi.fn(), cancel: vi.fn(async () => Promise.reject(new Error('busy'))), heard: 'pods' };
    await expect(endDictation('SEND', voice, into)).rejects.toThrow('busy');
    expect(into.send).toHaveBeenCalledWith('pods');
  });

  it('nothing heard changes nothing and says so', async () => {
    const into = box('typed');
    expect(await endDictation('SEND', { stop: async () => null, cancel: vi.fn() }, into)).toBe(false);
    expect(await endDictation('KEEP', { stop: async () => null, cancel: vi.fn() }, into)).toBe(false);
    expect(into.send).not.toHaveBeenCalled();
    expect(into.setText).not.toHaveBeenCalled();
  });

  it('a failure to read is the caller’s to tell', async () => {
    await expect(endDictation('KEEP', { stop: async () => Promise.reject(new Error('offline')), cancel: vi.fn() }, box())).rejects.toThrow('offline');
  });

  it('puts dictated text after what is already typed', () => {
    expect(appendHeard('', 'hello')).toBe('hello');
    expect(appendHeard('Show my', 'pods')).toBe('Show my pods');
  });
});
