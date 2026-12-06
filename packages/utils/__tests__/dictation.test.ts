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
  const box = (typed = '') => ({ typed, setText: vi.fn(), send: vi.fn() });

  it('cancel throws the sound away and reads nothing', async () => {
    const voice = { stop: vi.fn(), cancel: vi.fn() };
    const into = box('kal');
    expect(await endDictation('CANCEL', voice, into)).toBe(true);
    expect(voice.cancel).toHaveBeenCalledTimes(1);
    expect(voice.stop).not.toHaveBeenCalled();
    expect(into.setText).not.toHaveBeenCalled();
  });

  it('done puts what was said after what is typed, to edit before sending', async () => {
    const into = box('Show my');
    expect(await endDictation('KEEP', { stop: async () => 'pods', cancel: vi.fn() }, into)).toBe(true);
    expect(into.setText).toHaveBeenCalledWith('Show my pods');
    expect(into.send).not.toHaveBeenCalled();
  });

  it('send sends what is typed and said together, and empties the box', async () => {
    const into = box('Show my');
    expect(await endDictation('SEND', { stop: async () => 'pods', cancel: vi.fn() }, into)).toBe(true);
    expect(into.send).toHaveBeenCalledWith('Show my pods');
    expect(into.setText).toHaveBeenCalledWith('');
    // Emptied before sending, so a box that cannot send yet can put the words back.
    expect(into.setText.mock.invocationCallOrder[0]).toBeLessThan(into.send.mock.invocationCallOrder[0]);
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

  it('send with only blank live words still reads the recording', async () => {
    const into = box();
    const voice = { stop: vi.fn(async () => 'pods'), cancel: vi.fn(), heard: '   ' };
    expect(await endDictation('SEND', voice, into)).toBe(true);
    expect(voice.stop).toHaveBeenCalledTimes(1);
    expect(voice.cancel).not.toHaveBeenCalled();
    expect(into.send).toHaveBeenCalledWith('pods');
  });

  it('done still waits for the final words, live words or not', async () => {
    const into = box();
    const voice = { stop: vi.fn(async () => 'kal ke pods dikhao'), cancel: vi.fn(), heard: 'kal ke pods' };
    expect(await endDictation('KEEP', voice, into)).toBe(true);
    expect(voice.stop).toHaveBeenCalledTimes(1);
    expect(into.setText).toHaveBeenCalledWith('kal ke pods dikhao');
    expect(into.send).not.toHaveBeenCalled();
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
