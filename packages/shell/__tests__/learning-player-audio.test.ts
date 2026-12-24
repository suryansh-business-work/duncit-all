/** The player's sound settings: presets, what the graph is set to, and reading saved settings back. */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AUDIO,
  EQ_PRESETS,
  EQ_PRESET_IDS,
  FLAT_EQ,
  HIGH_CUT_OFF_HZ,
  LOW_CUT_MAX_HZ,
  MAX_VOLUME,
  elementVolume,
  graphParams,
  isNeutralAudio,
  presetOf,
  toAudioSettings,
  toEqBands,
  type AudioSettings,
  type EqBands,
} from '../src/learning-player/learningAudio';

const settings = (changes: Partial<AudioSettings> = {}): AudioSettings => ({ ...DEFAULT_AUDIO, ...changes });

describe('the equaliser presets', () => {
  it('lists every preset once, each with five bands in range', () => {
    expect([...EQ_PRESET_IDS].sort()).toEqual(Object.keys(EQ_PRESETS).sort());
    EQ_PRESET_IDS.forEach((id) => {
      expect(EQ_PRESETS[id]).toHaveLength(5);
      EQ_PRESETS[id].forEach((gain) => expect(Math.abs(gain)).toBeLessThanOrEqual(12));
    });
  });

  it('names a preset from its bands', () => {
    EQ_PRESET_IDS.forEach((id) => expect(presetOf(EQ_PRESETS[id])).toBe(id));
    expect(presetOf(FLAT_EQ)).toBe('flat');
  });

  it('has no name for bands moved by hand', () => {
    expect(presetOf([1, 0, 0, 0, 0])).toBeNull();
    expect(presetOf([-3, -2, 2, 4, 2])).toBeNull();
  });
});

describe('isNeutralAudio', () => {
  it('is true for the defaults at normal and lower volume', () => {
    expect(isNeutralAudio(DEFAULT_AUDIO, 1)).toBe(true);
    expect(isNeutralAudio(DEFAULT_AUDIO, 0.4)).toBe(true);
    expect(isNeutralAudio(DEFAULT_AUDIO, 0)).toBe(true);
  });

  it('is false once the volume is boosted', () => {
    expect(isNeutralAudio(DEFAULT_AUDIO, 1.01)).toBe(false);
    expect(isNeutralAudio(DEFAULT_AUDIO, MAX_VOLUME)).toBe(false);
  });

  it.each([
    ['voice', settings({ voice: true })],
    ['bass', settings({ bass: true })],
    ['treble', settings({ treble: true })],
    ['night', settings({ night: true })],
    ['mono', settings({ mono: true })],
  ])('is false with %s on', (_flag, changed) => {
    expect(isNeutralAudio(changed, 1)).toBe(false);
  });

  it('is false for any equaliser but flat', () => {
    expect(isNeutralAudio(settings({ eq: EQ_PRESETS.speech }), 1)).toBe(false);
    expect(isNeutralAudio(settings({ eq: [0, 0, 0, 0, 1] }), 1)).toBe(false);
  });

  it('is false with a low cut or a high cut, and true when they are off', () => {
    expect(isNeutralAudio(settings({ lowCut: 80 }), 1)).toBe(false);
    expect(isNeutralAudio(settings({ lowCut: -5 }), 1)).toBe(true);
    expect(isNeutralAudio(settings({ highCut: HIGH_CUT_OFF_HZ - 1 }), 1)).toBe(false);
    expect(isNeutralAudio(settings({ highCut: HIGH_CUT_OFF_HZ }), 1)).toBe(true);
    expect(isNeutralAudio(settings({ highCut: 20000 }), 1)).toBe(true);
  });
});

describe('graphParams', () => {
  it('leaves everything off for the defaults', () => {
    expect(graphParams(DEFAULT_AUDIO, 1)).toEqual({
      lowCutHz: 10,
      highCutHz: 22000,
      bands: [0, 0, 0, 0, 0],
      compressor: { threshold: 0, knee: 0, ratio: 1, attack: 0.003, release: 0.25 },
      mono: false,
      gain: 1,
    });
  });

  it('adds only the part of the volume above 100 % as gain', () => {
    expect(graphParams(DEFAULT_AUDIO, 2).gain).toBe(2);
    expect(graphParams(DEFAULT_AUDIO, 0.3).gain).toBe(1);
    expect(graphParams(DEFAULT_AUDIO, 0).gain).toBe(1);
    expect(graphParams(DEFAULT_AUDIO, 9).gain).toBe(MAX_VOLUME);
    expect(graphParams(DEFAULT_AUDIO, -2).gain).toBe(1);
    expect(graphParams(DEFAULT_AUDIO, Number.NaN).gain).toBe(1);
  });

  it('keeps the low cut between 20 Hz and its maximum, and idles it under hearing when off', () => {
    expect(graphParams(settings({ lowCut: 100 }), 1).lowCutHz).toBe(100);
    expect(graphParams(settings({ lowCut: 5 }), 1).lowCutHz).toBe(20);
    expect(graphParams(settings({ lowCut: 1000 }), 1).lowCutHz).toBe(LOW_CUT_MAX_HZ);
    expect(graphParams(settings({ lowCut: 0 }), 1).lowCutHz).toBe(10);
    expect(graphParams(settings({ lowCut: -3 }), 1).lowCutHz).toBe(10);
  });

  it('keeps the high cut between 2 kHz and 16 kHz, and opens it fully when off', () => {
    expect(graphParams(settings({ highCut: 8000 }), 1).highCutHz).toBe(8000);
    expect(graphParams(settings({ highCut: 15999 }), 1).highCutHz).toBe(15999);
    expect(graphParams(settings({ highCut: 1000 }), 1).highCutHz).toBe(2000);
    expect(graphParams(settings({ highCut: HIGH_CUT_OFF_HZ }), 1).highCutHz).toBe(22000);
    expect(graphParams(settings({ highCut: 30000 }), 1).highCutHz).toBe(22000);
  });

  it('adds each one-tap filter to the equaliser bands', () => {
    expect(graphParams(settings({ voice: true }), 1).bands).toEqual([-3, -2, 3, 4, 0]);
    expect(graphParams(settings({ bass: true }), 1).bands).toEqual([6, 3, 0, 0, 0]);
    expect(graphParams(settings({ treble: true }), 1).bands).toEqual([0, 0, 0, 3, 6]);
    expect(graphParams(settings({ voice: true, bass: true, treble: true }), 1).bands).toEqual([3, 1, 3, 7, 6]);
    expect(graphParams(settings({ eq: EQ_PRESETS.speech, voice: true }), 1).bands).toEqual([-6, -4, 5, 8, 1]);
  });

  it('adds no one-tap filter to a band beyond the fifth, which only a hand-made list can have', () => {
    const sixBands = [0, 0, 0, 0, 0, 5] as unknown as EqBands;
    expect(graphParams(settings({ eq: sixBands, voice: true, bass: true }), 1).bands).toEqual([3, 1, 3, 4, 0, 5]);
  });

  it('keeps every band within 18 dB either way and reads a bad gain as 0', () => {
    const loud: EqBands = [12, 12, 12, 12, 12];
    expect(graphParams(settings({ eq: loud, voice: true, bass: true, treble: true }), 1).bands).toEqual([15, 13, 15, 18, 18]);
    expect(graphParams(settings({ eq: [-30, 30, 0, Number.NaN, -12] }), 1).bands).toEqual([-18, 18, 0, 0, -12]);
  });

  it('turns the night compressor on and the mono flag through', () => {
    expect(graphParams(settings({ night: true }), 1).compressor).toEqual({ threshold: -50, knee: 30, ratio: 12, attack: 0.003, release: 0.25 });
    expect(graphParams(settings({ night: false }), 1).compressor.ratio).toBe(1);
    expect(graphParams(settings({ mono: true }), 1).mono).toBe(true);
    expect(graphParams(DEFAULT_AUDIO, 1).mono).toBe(false);
  });
});

describe('elementVolume', () => {
  it('passes a volume up to 100 % and stops there; the graph adds the rest', () => {
    expect(elementVolume(0.5)).toBe(0.5);
    expect(elementVolume(1)).toBe(1);
    expect(elementVolume(2.5)).toBe(1);
  });

  it('never goes below 0 and reads a bad number as 0', () => {
    expect(elementVolume(-1)).toBe(0);
    expect(elementVolume(Number.NaN)).toBe(0);
    expect(elementVolume(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('toEqBands', () => {
  it('reads five numbers back, kept within 12 dB', () => {
    expect(toEqBands([1, 2, 3, 4, 5])).toEqual([1, 2, 3, 4, 5]);
    expect(toEqBands([20, -20, 0, 5, -5])).toEqual([12, -12, 0, 5, -5]);
  });

  it.each([
    ['not a list', 'flat'],
    ['too few', [1, 2, 3, 4]],
    ['too many', [1, 2, 3, 4, 5, 6]],
    ['a text', [1, 2, '3', 4, 5]],
    ['a NaN', [1, 2, Number.NaN, 4, 5]],
    ['an infinity', [1, 2, 3, Number.POSITIVE_INFINITY, 5]],
    ['a null', null],
    ['an object', { 0: 1 }],
  ])('falls back to flat for %s', (_name, value) => {
    expect(toEqBands(value)).toBe(FLAT_EQ);
  });
});

describe('toAudioSettings', () => {
  it('reads a complete saved setting back unchanged', () => {
    const saved: AudioSettings = { eq: [1, 2, 3, 4, 5], voice: true, bass: true, treble: true, night: true, mono: true, lowCut: 100, highCut: 8000 };
    expect(toAudioSettings(saved)).toEqual(saved);
  });

  it.each([[null], [undefined], ['text'], [42], [[]], [{}]])('uses the defaults for %j', (value) => {
    expect(toAudioSettings(value)).toEqual(DEFAULT_AUDIO);
  });

  it('turns a flag on only for a real true', () => {
    const read = toAudioSettings({ voice: 'true', bass: 1, treble: 'yes', night: null, mono: true });
    expect(read).toMatchObject({ voice: false, bass: false, treble: false, night: false, mono: true });
  });

  it('keeps the cuts within their ranges', () => {
    expect(toAudioSettings({ lowCut: 1000, highCut: 99999 })).toMatchObject({ lowCut: LOW_CUT_MAX_HZ, highCut: HIGH_CUT_OFF_HZ });
    expect(toAudioSettings({ lowCut: -5, highCut: 100 })).toMatchObject({ lowCut: 0, highCut: 2000 });
  });

  it('falls back for a cut that is not a finite number', () => {
    expect(toAudioSettings({ lowCut: '100', highCut: '8000' })).toMatchObject({ lowCut: 0, highCut: HIGH_CUT_OFF_HZ });
    expect(toAudioSettings({ lowCut: Number.NaN, highCut: Number.NaN })).toMatchObject({ lowCut: 0, highCut: HIGH_CUT_OFF_HZ });
  });

  it('reads a bad equaliser as flat', () => {
    expect(toAudioSettings({ eq: [1, 2, 3] }).eq).toBe(FLAT_EQ);
  });
});
