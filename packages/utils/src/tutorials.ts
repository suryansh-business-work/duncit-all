/**
 * Tutorials — the short how-to videos both apps list under the account menu.
 * Framework-free (rule 56): the filter contract, the "watched" rule and the
 * share/deep-link shape live here once, so mWeb and the native app cannot
 * disagree about when a video counts as watched or what a link opens.
 */

/** The page both apps open (mWeb path; native's linking path is `learnings`). The product calls the feature "Learnings"; code keeps the tutorial name. */
export const TUTORIALS_PATH = '/learnings';

/** Languages a tutorial is recorded in. Mirrors the server TutorialLanguage enum. */
export const TUTORIAL_LANGUAGES = ['en', 'hi'] as const;
export type TutorialLanguageCode = (typeof TUTORIAL_LANGUAGES)[number];

/** The language toggle, in display order — each label is a translation key. */
export const TUTORIAL_LANGUAGE_OPTIONS: readonly { value: TutorialLanguageCode; labelKey: string }[] = [
  { value: 'en', labelKey: 'mweb.tutorials.languageEnglish' },
  { value: 'hi', labelKey: 'mweb.tutorials.languageHindi' },
];

/** The subtitles button's label for each choice (a CaptionChoice from video-player) — each a translation key. */
export const TUTORIAL_CAPTION_LABEL_KEYS: Readonly<Record<TutorialLanguageCode | 'off', string>> = {
  en: 'mweb.tutorials.captionsEn',
  hi: 'mweb.tutorials.captionsHi',
  off: 'mweb.tutorials.captionsOff',
};

/** The same recording spoken in another language, as the server stores it beside the video. */
export interface TutorialAudioVersionLike {
  language: string;
  video_url: string;
}

/** The fields of a tutorial the audio-language control reads. */
export interface TutorialSpoken {
  language: string;
  video_url: string;
  audio_versions: readonly TutorialAudioVersionLike[];
}

export interface TutorialAudio {
  /** Every language it can be heard in, in {@link TUTORIAL_LANGUAGES} order. The control shows from two up. */
  available: TutorialLanguageCode[];
  language: TutorialLanguageCode;
  /** The video to play for that language. */
  video_url: string;
}

/**
 * Which language a video is heard in: the first of `wanted` it has (the member's
 * saved choice, then the feed's language filter, then the UI's language —
 * `hi-IN` reads as `hi`), else the one it was recorded in.
 */
export function tutorialAudio(item: TutorialSpoken, wanted: readonly (string | null)[]): TutorialAudio {
  const urls = new Map<string, string>(item.audio_versions.map((version) => [version.language, version.video_url]));
  // The recording itself wins over a version saved under the same language.
  urls.set(item.language, item.video_url);
  const available = TUTORIAL_LANGUAGES.filter((language) => urls.has(language));
  const asked = wanted.map((language) => language?.trim().toLowerCase().split(/[-_]/)[0]);
  const code = asked.find((value) => isLanguage(value) && urls.has(value)) as TutorialLanguageCode | undefined;
  const language = code ?? (item.language as TutorialLanguageCode);
  return { available, language, video_url: urls.get(language) as string };
}

/** The one-button language control: each language the video has, then the first again. */
export function nextTutorialAudio({ available, language }: Pick<TutorialAudio, 'available' | 'language'>): TutorialLanguageCode {
  return available[(available.indexOf(language) + 1) % available.length] as TutorialLanguageCode;
}

/** A saved audio choice read back from storage: a known language, anything else null. */
export const toTutorialAudioChoice = (value: unknown): TutorialLanguageCode | null => (isLanguage(value) ? value : null);

/** The audio-language button's label for each language — each a translation key. */
export const TUTORIAL_LANGUAGE_LABEL_KEYS: Readonly<Record<TutorialLanguageCode, string>> = Object.fromEntries(
  TUTORIAL_LANGUAGE_OPTIONS.map(({ value, labelKey }) => [value, labelKey]),
) as Record<TutorialLanguageCode, string>;

/**
 * How far two recordings of one video may differ in length, in seconds. The
 * language changes at the playhead and the subtitles belong to the first
 * recording, so another language must follow the same timeline.
 */
export const TUTORIAL_AUDIO_MAX_DRIFT_SEC = 2;

/** False when both lengths are known and too far apart to be the same recording. */
export const isSameRecordingLength = (mainSec: number, versionSec: number): boolean =>
  mainSec <= 0 || versionSec <= 0 || Math.abs(mainSec - versionSec) <= TUTORIAL_AUDIO_MAX_DRIFT_SEC;

/** "Show" in the filter sheet: everything, what the member saved, or what is left to watch. */
export const TUTORIAL_SHOWS = ['saved', 'unwatched'] as const;
export type TutorialShow = (typeof TUTORIAL_SHOWS)[number];

/** The "Show" choices, in display order — each label is a translation key. */
export const TUTORIAL_SHOW_OPTIONS: readonly { value: TutorialShow; labelKey: string }[] = [
  { value: 'saved', labelKey: 'mweb.tutorials.showSaved' },
  { value: 'unwatched', labelKey: 'mweb.tutorials.showUnwatched' },
];

/** Seconds of playback after which a video counts as started. */
export const TUTORIAL_PLAY_SECONDS = 3;

/** Share of the video a member must have played for it to count as watched. */
export const TUTORIAL_WATCHED_RATIO = 0.9;

/** Longest comment the server accepts — the forms check the same number. */
export const TUTORIAL_COMMENT_MAX = 1000;

/** Tutorials per feed page. */
export const TUTORIAL_PAGE_SIZE = 10;

/**
 * True once `position` (seconds played) reaches {@link TUTORIAL_WATCHED_RATIO}
 * of `duration`. An unknown or zero duration never counts — the player's
 * `ended` event covers that case.
 */
export function hasWatchedEnough(position: number, duration: number): boolean {
  if (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0) return false;
  return position / duration >= TUTORIAL_WATCHED_RATIO;
}

/** The feed's filters as both apps hold them. Empty strings mean "any". */
export interface TutorialFilters {
  search: string;
  topic: string;
  language: TutorialLanguageCode | '';
  show: TutorialShow | '';
  /** A tutorial to bring into view first (from a shared link). */
  focus: string;
}

/** The query-string names the filters travel under (mWeb URL, native route params). */
export const TUTORIAL_FILTER_PARAMS = { search: 'q', topic: 'topic', language: 'lang', show: 'show', focus: 'v' } as const;

const isLanguage = (value: unknown): value is TutorialLanguageCode =>
  typeof value === 'string' && (TUTORIAL_LANGUAGES as readonly string[]).includes(value);

const isShow = (value: unknown): value is TutorialShow =>
  typeof value === 'string' && (TUTORIAL_SHOWS as readonly string[]).includes(value);

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Reads filters from a param lookup (URLSearchParams.get or a route-params record). */
export function parseTutorialFilters(read: (name: string) => unknown): TutorialFilters {
  const language = read(TUTORIAL_FILTER_PARAMS.language);
  const show = read(TUTORIAL_FILTER_PARAMS.show);
  return {
    search: text(read(TUTORIAL_FILTER_PARAMS.search)),
    topic: text(read(TUTORIAL_FILTER_PARAMS.topic)),
    language: isLanguage(language) ? language : '',
    show: isShow(show) ? show : '',
    focus: text(read(TUTORIAL_FILTER_PARAMS.focus)),
  };
}

/** The filters as query params — only the ones that are set, so a clean feed has a clean URL. */
export function tutorialFilterParams(filters: Partial<TutorialFilters>): Record<string, string> {
  const params: Record<string, string> = {};
  const search = text(filters.search);
  const topic = text(filters.topic);
  const focus = text(filters.focus);
  if (search) params[TUTORIAL_FILTER_PARAMS.search] = search;
  if (topic) params[TUTORIAL_FILTER_PARAMS.topic] = topic;
  if (isLanguage(filters.language)) params[TUTORIAL_FILTER_PARAMS.language] = filters.language;
  if (isShow(filters.show)) params[TUTORIAL_FILTER_PARAMS.show] = filters.show;
  if (focus) params[TUTORIAL_FILTER_PARAMS.focus] = focus;
  return params;
}

/** The variables the `tutorials` query takes for these filters and page. */
export function tutorialFeedVariables(filters: TutorialFilters, page = 1) {
  return {
    search: filters.search || null,
    topic: filters.topic || null,
    language: filters.language || null,
    saved: filters.show === 'saved' || null,
    unwatched: filters.show === 'unwatched' || null,
    // Only page 1 leads with the shared video, so later pages page the same list.
    focus: page === 1 ? filters.focus || null : null,
    page,
    page_size: TUTORIAL_PAGE_SIZE,
  };
}

/** True when any filter narrows the feed (the empty state offers "Clear filters"). */
export const hasTutorialFilters = (filters: TutorialFilters) =>
  Boolean(filters.search || filters.topic || filters.language || filters.show);

/** How many choices the filter sheet holds — the number on its button. Search and topics have their own controls. */
export const tutorialSheetFilterCount = (filters: TutorialFilters) =>
  (filters.language ? 1 : 0) + (filters.show ? 1 : 0);

/** Every filter off; what "Clear filters" sets. */
export const NO_TUTORIAL_FILTERS: TutorialFilters = { search: '', topic: '', language: '', show: '', focus: '' };

/** The link a shared tutorial opens: the feed with that video brought first. */
export function tutorialShareUrl(origin: string, tutorialId: string): string {
  const base = origin.replace(/\/+$/, '');
  return `${base}${TUTORIALS_PATH}?${TUTORIAL_FILTER_PARAMS.focus}=${encodeURIComponent(tutorialId)}`;
}

/** `m:ss` for a length in seconds (`2:05`); an hour or more reads `h:mm:ss`. */
export function formatTutorialDuration(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = String(safe % 60).padStart(2, '0');
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`;
  return `${minutes}:${seconds}`;
}

/** Moves the focused tutorial to the front of a page, so a shared link opens on it. */
export function withFocusedFirst<T extends { id: string }>(rows: readonly T[], focusId: string): T[] {
  if (!focusId) return [...rows];
  const index = rows.findIndex((row) => row.id === focusId);
  const focused = rows[index];
  if (index <= 0 || focused === undefined) return [...rows];
  return [focused, ...rows.slice(0, index), ...rows.slice(index + 1)];
}

/** True once enough has played to say the member started the video. */
export const hasStartedTutorial = (position: number): boolean =>
  Number.isFinite(position) && position >= TUTORIAL_PLAY_SECONDS;


/** What one tap on "back" / "forward" moves by, in seconds. */
export const TUTORIAL_SEEK_STEP = 5;

/** The member actions Support can switch on and off (the `tutorialOptions` query). */
export interface TutorialOptionFlags {
  allow_comments: boolean;
  allow_share: boolean;
  allow_download: boolean;
  allow_save: boolean;
  allow_rating: boolean;
  allow_report: boolean;
  show_insights: boolean;
}

/**
 * What the apps offer until the options arrive, and if they never do: the
 * server's own defaults. It refuses a switched-off action either way.
 */
export const DEFAULT_TUTORIAL_OPTIONS: TutorialOptionFlags = {
  allow_comments: true,
  allow_share: true,
  allow_download: false,
  allow_save: true,
  allow_rating: true,
  allow_report: true,
  show_insights: true,
};

/** The fields of a tutorial the menu, the ratings and the insights read. */
export interface TutorialEngagement {
  like_count: number;
  comment_count: number;
  view_count: number;
  share_count: number;
  save_count: number;
  helpful_count: number;
  not_helpful_count: number;
  watched_by_me: boolean;
  saved_by_me: boolean;
  helpful_by_me?: boolean | null;
}

export type TutorialMenuAction = 'save' | 'watched' | 'helpful' | 'notHelpful' | 'insights' | 'download' | 'report';

export interface TutorialMenuItem {
  action: TutorialMenuAction;
  labelKey: string;
  /** The member's current choice, drawn ticked. */
  active: boolean;
  /** Nothing left to do: already watched. */
  disabled: boolean;
}

/**
 * The three-dot menu on a video, in order, for this member and Support's
 * switches. One list for both apps, so neither can offer what the other hides.
 */
export function tutorialMenu(item: TutorialEngagement, options: TutorialOptionFlags): TutorialMenuItem[] {
  const menu: TutorialMenuItem[] = [];
  const add = (action: TutorialMenuAction, labelKey: string, state: Partial<TutorialMenuItem> = {}) =>
    menu.push({ action, labelKey, active: false, disabled: false, ...state });
  if (options.allow_save) {
    add('save', item.saved_by_me ? 'mweb.tutorials.menuUnsave' : 'mweb.tutorials.menuSave', { active: item.saved_by_me });
  }
  add('watched', item.watched_by_me ? 'mweb.tutorials.menuWatched' : 'mweb.tutorials.menuMarkWatched', {
    active: item.watched_by_me,
    disabled: item.watched_by_me,
  });
  if (options.allow_rating) {
    add('helpful', 'mweb.tutorials.menuHelpful', { active: item.helpful_by_me === true });
    add('notHelpful', 'mweb.tutorials.menuNotHelpful', { active: item.helpful_by_me === false });
  }
  if (options.show_insights) add('insights', 'mweb.tutorials.menuInsights');
  if (options.allow_download) add('download', 'mweb.tutorials.menuDownload');
  if (options.allow_report) add('report', 'mweb.tutorials.menuReport');
  return menu;
}

/** The answer a tap sends: the same answer again takes it back. */
export const nextTutorialRating = (item: TutorialEngagement, helpful: boolean): boolean | null =>
  item.helpful_by_me === helpful ? null : helpful;

const ratingPart = (current: boolean | null | undefined, side: boolean) => (current === side ? 1 : 0);

/** The card after the member's answer becomes `next`, before the server confirms it. */
export function withTutorialRating(
  item: TutorialEngagement,
  next: boolean | null,
): Pick<TutorialEngagement, 'helpful_by_me' | 'helpful_count' | 'not_helpful_count'> {
  const was = item.helpful_by_me ?? null;
  return {
    helpful_by_me: next,
    helpful_count: Math.max(0, item.helpful_count - ratingPart(was, true) + ratingPart(next, true)),
    not_helpful_count: Math.max(0, item.not_helpful_count - ratingPart(was, false) + ratingPart(next, false)),
  };
}

/** The card after a tap on save, before the server confirms it. */
export function withTutorialSave(item: TutorialEngagement): Pick<TutorialEngagement, 'saved_by_me' | 'save_count'> {
  const saved = !item.saved_by_me;
  return { saved_by_me: saved, save_count: Math.max(0, item.save_count + (saved ? 1 : -1)) };
}

export interface TutorialInsightFigure {
  key: string;
  labelKey: string;
  value: number;
}

/** What "Insights" shows a member about one video, in order. */
export function tutorialInsightFigures(item: TutorialEngagement): TutorialInsightFigure[] {
  return [
    { key: 'views', labelKey: 'mweb.tutorials.insightViews', value: item.view_count },
    { key: 'likes', labelKey: 'mweb.tutorials.insightLikes', value: item.like_count },
    { key: 'comments', labelKey: 'mweb.tutorials.insightComments', value: item.comment_count },
    { key: 'shares', labelKey: 'mweb.tutorials.insightShares', value: item.share_count },
    { key: 'saves', labelKey: 'mweb.tutorials.insightSaves', value: item.save_count },
    { key: 'helpful', labelKey: 'mweb.tutorials.insightHelpful', value: item.helpful_count },
    { key: 'notHelpful', labelKey: 'mweb.tutorials.insightNotHelpful', value: item.not_helpful_count },
  ];
}
