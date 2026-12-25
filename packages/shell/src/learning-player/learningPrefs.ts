/**
 * What the player remembers between videos and visits, in `localStorage`: the
 * volume, speed, picture quality, language, subtitles and sound filters. The
 * picture filters (zoom, flip, turn) start fresh on each video.
 */
import { toCaptionChoice, toTutorialAudioChoice, type CaptionChoice, type TutorialLanguageCode } from '@duncit/utils';
import { DEFAULT_AUDIO, MAX_VOLUME, toAudioSettings, type AudioSettings } from './learningAudio';
import { LEARNING_LOGGER, LEARNING_LOG_PAGE, messageOf } from './learning';
import { clampSpeed } from './learningSpeed';
import { DEFAULT_CAPTION_STYLE, toCaptionStyle, type CaptionStyle } from './learningStyle';

export const LEARNING_PREFS_KEY = 'duncit.learning.player.v1';

/** The quality choice that lets the player pick: the others are a rendition's label. */
export const QUALITY_AUTO = 'auto';
/** The stored file itself, whatever lower-quality copies exist. */
export const QUALITY_ORIGINAL = 'original';

export interface LearningPrefs {
  /** 0..3: 1 is 100 %, up to 300 % through the audio graph. */
  volume: number;
  muted: boolean;
  rate: number;
  preservePitch: boolean;
  /** `auto` or a rendition label such as `720p`. */
  quality: string;
  /** The language the viewer last chose; null until they do. */
  language: TutorialLanguageCode | null;
  /** The subtitle track they last chose, or `off`; null until they choose. */
  captions: CaptionChoice | null;
  captionStyle: CaptionStyle;
  audio: AudioSettings;
  autoplayNext: boolean;
  theater: boolean;
  miniPlayer: boolean;
  /** The keyboard shortcuts work anywhere on the page, not only on the player. */
  pageShortcuts: boolean;
}

export const DEFAULT_PREFS: LearningPrefs = {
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
};

const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);

/** Saved preferences read back: every field that is missing or wrong is its default. */
export function toPrefs(value: unknown): LearningPrefs {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof LearningPrefs, unknown>>;
  const volume = typeof raw.volume === 'number' && Number.isFinite(raw.volume) ? Math.min(MAX_VOLUME, Math.max(0, raw.volume)) : DEFAULT_PREFS.volume;
  return {
    volume,
    muted: flag(raw.muted, DEFAULT_PREFS.muted),
    rate: typeof raw.rate === 'number' ? clampSpeed(raw.rate) : DEFAULT_PREFS.rate,
    preservePitch: flag(raw.preservePitch, DEFAULT_PREFS.preservePitch),
    quality: typeof raw.quality === 'string' && raw.quality ? raw.quality : DEFAULT_PREFS.quality,
    language: toTutorialAudioChoice(raw.language),
    captions: toCaptionChoice(raw.captions),
    captionStyle: toCaptionStyle(raw.captionStyle),
    audio: toAudioSettings(raw.audio),
    autoplayNext: flag(raw.autoplayNext, DEFAULT_PREFS.autoplayNext),
    theater: flag(raw.theater, DEFAULT_PREFS.theater),
    miniPlayer: flag(raw.miniPlayer, DEFAULT_PREFS.miniPlayer),
    pageShortcuts: flag(raw.pageShortcuts, DEFAULT_PREFS.pageShortcuts),
  };
}

/** Browsers that block storage (private mode, a full disk) throw on access: the player then just forgets. */
function storageOf(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch (error: unknown) {
    LEARNING_LOGGER.debug(LEARNING_LOG_PAGE, 'prefsStorage', { message: messageOf(error) });
    return null;
  }
}

export function loadPrefs(storage: Storage | null = storageOf()): LearningPrefs {
  try {
    const text = storage?.getItem(LEARNING_PREFS_KEY);
    return toPrefs(text ? (JSON.parse(text) as unknown) : null);
  } catch (error: unknown) {
    LEARNING_LOGGER.debug(LEARNING_LOG_PAGE, 'prefsRead', { message: messageOf(error) });
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: LearningPrefs, storage: Storage | null = storageOf()): void {
  try {
    storage?.setItem(LEARNING_PREFS_KEY, JSON.stringify(prefs));
  } catch (error: unknown) {
    LEARNING_LOGGER.debug(LEARNING_LOG_PAGE, 'prefsWrite', { message: messageOf(error) });
  }
}
