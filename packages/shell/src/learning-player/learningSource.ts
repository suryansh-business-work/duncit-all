/**
 * Which recording and which file the `<video>` plays: the languages a video
 * has, the qualities of each, and what "Auto" picks for this screen and line.
 */
import { TUTORIAL_LANGUAGES, type TutorialLanguageCode } from '@duncit/utils';
import { QUALITY_AUTO, QUALITY_ORIGINAL } from './learningPrefs';
import type { LearningChapter, LearningRendition, LearningVideo } from './types';

/** One recording of a video: its own row (another language), or an audio version of the same row. */
export interface LearningVariant {
  /** The row that owns the progress, the captions and the chapters. */
  id: string;
  language: TutorialLanguageCode;
  title: string;
  video_url: string;
  thumbnail_url: string;
  duration_sec: number;
  chapters: readonly LearningChapter[];
  renditions: readonly LearningRendition[];
  /** An audio version: the same timeline, so the same second is the same moment. */
  sameTimeline: boolean;
}

const isCode = (value: string): value is TutorialLanguageCode => (TUTORIAL_LANGUAGES as readonly string[]).includes(value);

/** `hi-IN` → `hi`; null when it is not a language this player knows. */
export function languageCode(value: string | null | undefined): TutorialLanguageCode | null {
  const prefix = value?.trim().toLowerCase().split(/[-_]/)[0] ?? '';
  return isCode(prefix) ? prefix : null;
}

/**
 * Every language the video can be watched in, its own first. The other
 * recordings come from `language_versions` (their own rows and timelines), then
 * from `audio_versions` for languages not yet covered (one timeline).
 */
export function learningVariants(learning: LearningVideo): LearningVariant[] {
  const own: LearningVariant = {
    id: learning.id,
    language: languageCode(learning.language) ?? 'en',
    title: learning.title,
    video_url: learning.video_url,
    thumbnail_url: learning.thumbnail_url,
    duration_sec: learning.duration_sec,
    chapters: learning.chapters ?? [],
    renditions: learning.renditions ?? [],
    sameTimeline: false,
  };
  const variants = [own];
  (learning.language_versions ?? []).forEach((version) => {
    if (!variants.some((variant) => variant.language === version.language)) variants.push({ ...version, sameTimeline: false });
  });
  learning.audio_versions.forEach((version) => {
    const language = languageCode(version.language);
    if (language && !variants.some((variant) => variant.language === language)) variants.push({ ...own, language, video_url: version.video_url, renditions: [], sameTimeline: true });
  });
  return variants;
}

/**
 * A row in the words of its `language` recording, for headings and lists that
 * follow the player's switch. Its id, files and progress stay the row's own,
 * so the video that is open is not mounted again.
 */
export function rowInLanguage<T extends LearningVideo>(row: T, language: TutorialLanguageCode | undefined): T {
  const version = row.language_versions?.find((candidate) => candidate.language === language);
  if (!version) return row;
  return {
    ...row,
    title: version.title,
    description: version.description ?? row.description,
    thumbnail_url: version.thumbnail_url,
    duration_sec: version.duration_sec,
    ...(version.playlist ? { playlist: version.playlist } : {}),
  };
}

/** The first of the wanted languages the video has (the viewer's choice, then their locale); else its own. */
export function pickVariant(variants: readonly LearningVariant[], wanted: readonly (string | null | undefined)[]): LearningVariant {
  const codes = wanted.map(languageCode);
  const hit = codes.map((code) => variants.find((variant) => variant.language === code)).find(Boolean);
  return hit ?? (variants[0] as LearningVariant);
}

/** The other language's variant: the next one in order, for the one-tap switch. */
export function otherVariant(variants: readonly LearningVariant[], current: TutorialLanguageCode): LearningVariant | null {
  if (variants.length < 2) return null;
  const index = variants.findIndex((variant) => variant.language === current);
  return variants[(index + 1) % variants.length] as LearningVariant;
}

/** One file the video can play. */
export interface SourceOption {
  /** "1080p"; empty for the original file. */
  label: string;
  /** 0 for the original: its size is not told, it is the best there is. */
  height: number;
  url: string;
  size_bytes: number;
  original: boolean;
}

/** The original file first, then each lower-quality copy, best first. */
export function sourceOptions(variant: Pick<LearningVariant, 'video_url' | 'renditions'>, originalBytes = 0): SourceOption[] {
  const copies = [...variant.renditions].sort((a, b) => b.height - a.height);
  return [
    { label: '', height: 0, url: variant.video_url, size_bytes: originalBytes, original: true },
    ...copies.map((copy) => ({ ...copy, original: false })),
  ];
}

/** What the screen and line allow: the player's height in device pixels, the line's speed, the data saver. */
export interface SourceEnvironment {
  /** The player's height in CSS px. */
  height: number;
  pixelRatio?: number;
  /** `navigator.connection.downlink`, Mbit/s. */
  downlink?: number;
  saveData?: boolean;
}

/** The tallest picture worth fetching on this line. */
function networkCap(env: SourceEnvironment): number {
  if (env.saveData) return 480;
  if (env.downlink === undefined) return Number.POSITIVE_INFINITY;
  if (env.downlink < 1) return 360;
  if (env.downlink < 2.5) return 480;
  return env.downlink < 5 ? 720 : Number.POSITIVE_INFINITY;
}

/**
 * The file to play. A saved quality that this video has wins; otherwise Auto:
 * the smallest copy that is as tall as the screen needs and the line allows,
 * else the original.
 */
export function pickSource(options: readonly SourceOption[], choice: string, env: SourceEnvironment): { option: SourceOption; auto: boolean } {
  const original = options[0] as SourceOption;
  if (choice === QUALITY_ORIGINAL) return { option: original, auto: false };
  const chosen = choice === QUALITY_AUTO ? undefined : options.find((option) => !option.original && option.label === choice);
  if (chosen) return { option: chosen, auto: false };
  const needed = Math.min(env.height * (env.pixelRatio ?? 1), networkCap(env));
  const copies = options.filter((option) => !option.original).sort((a, b) => a.height - b.height);
  return { option: copies.find((copy) => copy.height >= needed) ?? original, auto: true };
}

/** "12.4 MB" / "1.2 GB": a file's size for the quality menu and the download menu; empty when it is not known. */
export function sizeText(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const kb = Math.max(1, Math.round(bytes / 1024));
  if (kb < 1024) return `${kb} KB`;
  // Rounded to the figure shown, so 1023.97 MB reads as 1.0 GB and never as 1024.0 MB.
  const mb = Math.round((kb / 1024) * 10) / 10;
  return mb < 1024 ? `${mb.toFixed(1)} MB` : `${(Math.round((kb / 1024 ** 2) * 10) / 10).toFixed(1)} GB`;
}

/** The screen and line as the browser tells them (the Network Information API is not in every browser). */
export function readSourceEnvironment(height: number): SourceEnvironment {
  const { connection } = globalThis.navigator as Navigator & { connection?: { downlink?: number; saveData?: boolean } };
  return { height, pixelRatio: globalThis.devicePixelRatio || 1, downlink: connection?.downlink, saveData: connection?.saveData };
}
