/**
 * Live dictation, shared by every platform: a stored choice is read safely, the
 * engine listens in the app's language, the heard words join cleanly, and the
 * final words follow the mode (live at once, or the server's reading with the
 * live words standing in when it fails).
 */
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_DICTATION_MODE, DICTATION_MODES, dictationLanguage, joinHeard, parseDictationMode, settleHeard } from '../src/dictation-live';

describe('the mode', () => {
  it('is Live first, and offers Live and Live + accuracy check', () => {
    expect(DEFAULT_DICTATION_MODE).toBe('LIVE');
    expect(DICTATION_MODES).toEqual(['LIVE', 'LIVE_ACCURATE']);
  });

  it('reads a stored choice, and falls back to Live for nothing or anything unknown', () => {
    expect(parseDictationMode('LIVE_ACCURATE')).toBe('LIVE_ACCURATE');
    expect(parseDictationMode('LIVE')).toBe('LIVE');
    expect(parseDictationMode(null)).toBe('LIVE');
    expect(parseDictationMode('live_accurate')).toBe('LIVE');
    expect(parseDictationMode(3)).toBe('LIVE');
  });
});

describe('the language the engine listens in', () => {
  it('is Hindi for a Hindi app, and Indian English otherwise', () => {
    expect(dictationLanguage('hi')).toBe('hi-IN');
    expect(dictationLanguage('HI-in')).toBe('hi-IN');
    expect(dictationLanguage('en')).toBe('en-IN');
    expect(dictationLanguage(undefined)).toBe('en-IN');
  });
});

describe('joinHeard', () => {
  it('joins the settled and unsure words with single spaces, leaving out empty parts', () => {
    expect(joinHeard('kal ke ', '', '  pods')).toBe('kal ke pods');
    expect(joinHeard()).toBe('');
    expect(joinHeard(' ', '')).toBe('');
  });
});

describe('settleHeard', () => {
  const live = (words: string, complete = true) => ({ words, complete });

  it('in Live, takes the engine words at once without reading the recording', async () => {
    const read = vi.fn(async () => 'server words');
    expect(await settleHeard('LIVE', live(' kal ke pods '), read)).toBe('kal ke pods');
    expect(await settleHeard('LIVE', live(''), read)).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('reads the recording in Live + accuracy check, when there is no engine, or when the engine broke off', async () => {
    const read = vi.fn(async () => ' kal ke pods dikhao ');
    expect(await settleHeard('LIVE_ACCURATE', live('kal ke pod'), read)).toBe('kal ke pods dikhao');
    expect(await settleHeard('LIVE', null, read)).toBe('kal ke pods dikhao');
    expect(await settleHeard('LIVE', live('kal ke', false), read)).toBe('kal ke pods dikhao');
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('keeps the live words when the server hears nothing or fails', async () => {
    expect(await settleHeard('LIVE_ACCURATE', live('kal ke pods'), async () => null)).toBe('kal ke pods');
    expect(await settleHeard('LIVE_ACCURATE', live('kal ke pods'), async () => '  ')).toBe('kal ke pods');
    expect(await settleHeard('LIVE_ACCURATE', live('kal ke pods'), async () => Promise.reject(new Error('offline')))).toBe('kal ke pods');
  });

  it('is nothing when nobody was heard, and throws a failure only with no live words to fall back on', async () => {
    expect(await settleHeard('LIVE_ACCURATE', live(''), async () => null)).toBeNull();
    expect(await settleHeard('LIVE', null, async () => null)).toBeNull();
    await expect(settleHeard('LIVE', null, async () => Promise.reject(new Error('offline')))).rejects.toThrow('offline');
    await expect(settleHeard('LIVE_ACCURATE', live(' '), async () => Promise.reject(new Error('offline')))).rejects.toThrow('offline');
  });
});
