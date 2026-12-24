/**
 * The player's sound settings and what they mean for the Web Audio graph. All
 * numbers are decided here, in plain functions; `learningAudioGraph.ts` only
 * hands them to the browser's nodes.
 */

/** The five equaliser bands, in Hz: low shelf, three peaks, high shelf. */
export const EQ_BANDS_HZ = [60, 230, 910, 3600, 14000] as const;
/** One band's range, in dB. */
export const EQ_RANGE_DB = 12;
/** The loudest the volume can be pushed to, as a share of normal (300 %). */
export const MAX_VOLUME = 3;
/** A high cut at or above this is "off". */
export const HIGH_CUT_OFF_HZ = 16000;
/** The lowest a high cut goes. */
export const HIGH_CUT_MIN_HZ = 2000;
/** The highest a low cut goes (0 is "off"). */
export const LOW_CUT_MAX_HZ = 400;

export type EqBands = readonly [number, number, number, number, number];

export interface AudioSettings {
  /** The five band gains in dB, −12..12. */
  eq: EqBands;
  /** Speech lifted out of the room: a little less mud, more presence. */
  voice: boolean;
  bass: boolean;
  treble: boolean;
  /** Night mode: a compressor so loud parts stay down and quiet parts are heard. */
  night: boolean;
  mono: boolean;
  /** Hz under which sound is cut; 0 is off. */
  lowCut: number;
  /** Hz over which sound is cut; {@link HIGH_CUT_OFF_HZ} or more is off. */
  highCut: number;
}

export const FLAT_EQ: EqBands = [0, 0, 0, 0, 0];

export const DEFAULT_AUDIO: AudioSettings = {
  eq: FLAT_EQ,
  voice: false,
  bass: false,
  treble: false,
  night: false,
  mono: false,
  lowCut: 0,
  highCut: HIGH_CUT_OFF_HZ,
};

/** The equaliser's presets; each label is `learning.player.audio.preset.<id>`. */
export type EqPresetId = 'flat' | 'speech' | 'bass' | 'treble' | 'warm' | 'bright';
export const EQ_PRESETS: Readonly<Record<EqPresetId, EqBands>> = {
  flat: FLAT_EQ,
  speech: [-3, -2, 2, 4, 1],
  bass: [6, 4, 0, -1, -1],
  treble: [-1, 0, 1, 4, 6],
  warm: [3, 2, 0, -2, -3],
  bright: [-2, -1, 1, 3, 5],
};
export const EQ_PRESET_IDS: readonly EqPresetId[] = ['flat', 'speech', 'bass', 'treble', 'warm', 'bright'];

/** What each one-tap filter adds to the five bands, in dB. */
const VOICE_DB: EqBands = [-3, -2, 3, 4, 0];
const BASS_DB: EqBands = [6, 3, 0, 0, 0];
const TREBLE_DB: EqBands = [0, 0, 0, 3, 6];

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, Number.isFinite(value) ? value : 0));

/** The preset these band gains are, or null when they were moved by hand. */
export function presetOf(eq: EqBands): EqPresetId | null {
  return EQ_PRESET_IDS.find((id) => EQ_PRESETS[id].every((gain, index) => gain === eq[index])) ?? null;
}

/** True when nothing is changed: no graph is needed (and no CORS request is made for it). */
export function isNeutralAudio(settings: AudioSettings, volume: number): boolean {
  return (
    volume <= 1 &&
    presetOf(settings.eq) === 'flat' &&
    !settings.voice &&
    !settings.bass &&
    !settings.treble &&
    !settings.night &&
    !settings.mono &&
    settings.lowCut <= 0 &&
    settings.highCut >= HIGH_CUT_OFF_HZ
  );
}

export interface CompressorParams {
  threshold: number;
  knee: number;
  ratio: number;
  attack: number;
  release: number;
}

/** A compressor that does nothing (ratio 1), and the night one. */
const COMPRESSOR_OFF: CompressorParams = { threshold: 0, knee: 0, ratio: 1, attack: 0.003, release: 0.25 };
const COMPRESSOR_NIGHT: CompressorParams = { threshold: -50, knee: 30, ratio: 12, attack: 0.003, release: 0.25 };

export interface GraphParams {
  lowCutHz: number;
  highCutHz: number;
  /** Per band, dB. */
  bands: number[];
  compressor: CompressorParams;
  mono: boolean;
  /** The gain after everything: only the part of the volume above 100 % (1 below it). */
  gain: number;
}

/** The lowest the high-pass can sit while "off": under hearing. */
const LOW_CUT_IDLE_HZ = 10;

/** Everything the graph's nodes are set to, for these settings and this volume (0..{@link MAX_VOLUME}). */
export function graphParams(settings: AudioSettings, volume: number): GraphParams {
  const added: EqBands[] = [];
  if (settings.voice) added.push(VOICE_DB);
  if (settings.bass) added.push(BASS_DB);
  if (settings.treble) added.push(TREBLE_DB);
  return {
    lowCutHz: settings.lowCut > 0 ? clamp(settings.lowCut, 20, LOW_CUT_MAX_HZ) : LOW_CUT_IDLE_HZ,
    highCutHz: settings.highCut >= HIGH_CUT_OFF_HZ ? 22000 : clamp(settings.highCut, HIGH_CUT_MIN_HZ, HIGH_CUT_OFF_HZ),
    bands: settings.eq.map((gain, band) => clamp(gain + added.reduce((sum, db) => sum + (db[band] ?? 0), 0), -EQ_RANGE_DB * 1.5, EQ_RANGE_DB * 1.5)),
    compressor: settings.night ? COMPRESSOR_NIGHT : COMPRESSOR_OFF,
    mono: settings.mono,
    gain: Math.max(1, clamp(volume, 0, MAX_VOLUME)),
  };
}

/** The `<video>`'s own volume for a 0..3 volume: the element stops at 100 %, the graph's gain adds the rest. */
export const elementVolume = (volume: number): number => clamp(volume, 0, 1);

/** A saved band list read back: five numbers within range, else flat. */
export function toEqBands(value: unknown): EqBands {
  if (!Array.isArray(value) || value.length !== 5 || value.some((gain) => typeof gain !== 'number' || !Number.isFinite(gain))) return FLAT_EQ;
  return value.map((gain: number) => clamp(gain, -EQ_RANGE_DB, EQ_RANGE_DB)) as unknown as EqBands;
}

/** A saved audio setting read back from storage; anything wrong falls to its default. */
export function toAudioSettings(value: unknown): AudioSettings {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof AudioSettings, unknown>>;
  const flag = (name: 'voice' | 'bass' | 'treble' | 'night' | 'mono') => raw[name] === true;
  const hz = (name: 'lowCut' | 'highCut', fallback: number) => (typeof raw[name] === 'number' && Number.isFinite(raw[name]) ? (raw[name] as number) : fallback);
  return {
    eq: toEqBands(raw.eq),
    voice: flag('voice'),
    bass: flag('bass'),
    treble: flag('treble'),
    night: flag('night'),
    mono: flag('mono'),
    lowCut: clamp(hz('lowCut', 0), 0, LOW_CUT_MAX_HZ),
    highCut: clamp(hz('highCut', HIGH_CUT_OFF_HZ), HIGH_CUT_MIN_HZ, HIGH_CUT_OFF_HZ),
  };
}
