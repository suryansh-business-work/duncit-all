import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TUTORIAL_OPTIONS,
  NO_TUTORIAL_FILTERS,
  TUTORIAL_CAPTION_LABEL_KEYS,
  TUTORIAL_AUDIO_MAX_DRIFT_SEC,
  TUTORIAL_FILTER_PARAMS,
  TUTORIAL_LANGUAGE_LABEL_KEYS,
  TUTORIAL_LANGUAGE_OPTIONS,
  TUTORIAL_PAGE_SIZE,
  TUTORIALS_PATH,
  formatTutorialDuration,
  hasStartedTutorial,
  hasTutorialFilters,
  hasWatchedEnough,
  isSameRecordingLength,
  nextTutorialAudio,
  nextTutorialRating,
  parseTutorialFilters,
  toTutorialAudioChoice,
  tutorialAudio,
  tutorialFeedVariables,
  tutorialFilterParams,
  tutorialInsightFigures,
  tutorialMenu,
  tutorialSheetFilterCount,
  tutorialShareUrl,
  withFocusedFirst,
  withTutorialRating,
  withTutorialSave,
  type TutorialEngagement,
  type TutorialFilters,
} from '../src/tutorials';

const reader = (values: Record<string, unknown>) => (name: string) => values[name];
const EMPTY: TutorialFilters = { search: '', topic: '', language: '', show: '', focus: '' };

describe('parseTutorialFilters', () => {
  it('reads every filter from its query-string name and trims it', () => {
    const filters = parseTutorialFilters(
      reader({ q: '  join a pod ', topic: ' payments ', lang: 'hi', show: 'saved', v: ' t1 ' }),
    );
    expect(filters).toEqual({ search: 'join a pod', topic: 'payments', language: 'hi', show: 'saved', focus: 't1' });
  });

  it('reads URLSearchParams through its get()', () => {
    const params = new URLSearchParams('lang=en&topic=hosting');
    expect(parseTutorialFilters((name) => params.get(name))).toEqual({ ...EMPTY, topic: 'hosting', language: 'en' });
  });

  it('drops an unknown language and treats missing or non-string values as unset', () => {
    expect(parseTutorialFilters(reader({ lang: 'fr', q: 42, topic: null }))).toEqual(EMPTY);
    expect(parseTutorialFilters(reader({ lang: ['hi'] })).language).toBe('');
    expect(parseTutorialFilters(reader({ show: 'everything' })).show).toBe('');
    expect(NO_TUTORIAL_FILTERS).toEqual(EMPTY);
  });
});

describe('tutorialFilterParams', () => {
  it('writes only the filters that are set, under their URL names', () => {
    expect(tutorialFilterParams({ search: ' pods ', topic: '', language: 'hi', focus: 'abc' })).toEqual({
      [TUTORIAL_FILTER_PARAMS.search]: 'pods',
      [TUTORIAL_FILTER_PARAMS.language]: 'hi',
      [TUTORIAL_FILTER_PARAMS.focus]: 'abc',
    });
  });

  it('gives a clean feed a clean URL', () => {
    expect(tutorialFilterParams(EMPTY)).toEqual({});
    expect(tutorialFilterParams({})).toEqual({});
  });

  it('round-trips through parseTutorialFilters', () => {
    const filters: TutorialFilters = { search: 'refund', topic: 'payments', language: 'en', show: 'unwatched', focus: 'x9' };
    const params = new URLSearchParams(tutorialFilterParams(filters));
    expect(parseTutorialFilters((name) => params.get(name))).toEqual(filters);
  });
});

describe('hasWatchedEnough', () => {
  it('counts a video as watched from 90% of its length', () => {
    expect(hasWatchedEnough(89, 100)).toBe(false);
    expect(hasWatchedEnough(90, 100)).toBe(true);
    expect(hasWatchedEnough(100, 100)).toBe(true);
  });

  it('never counts a zero, negative or unknown duration', () => {
    expect(hasWatchedEnough(5, 0)).toBe(false);
    expect(hasWatchedEnough(5, -10)).toBe(false);
    expect(hasWatchedEnough(5, Number.NaN)).toBe(false);
    expect(hasWatchedEnough(5, Number.POSITIVE_INFINITY)).toBe(false);
    expect(hasWatchedEnough(Number.NaN, 100)).toBe(false);
  });
});

describe('tutorialFeedVariables', () => {
  it('sends empty filters as null and pages at the shared size', () => {
    expect(tutorialFeedVariables(EMPTY)).toEqual({
      search: null,
      topic: null,
      language: null,
      saved: null,
      unwatched: null,
      focus: null,
      page: 1,
      page_size: TUTORIAL_PAGE_SIZE,
    });
  });

  it('asks for the shared video on page 1 only, so later pages page the same list', () => {
    const filters: TutorialFilters = { search: 'pods', topic: 'hosting', language: 'hi', show: 'saved', focus: 't1' };
    expect(tutorialFeedVariables(filters)).toMatchObject({ saved: true, unwatched: null, focus: 't1', page: 1 });
    expect(tutorialFeedVariables(filters, 3)).toEqual({
      search: 'pods',
      topic: 'hosting',
      language: 'hi',
      saved: true,
      unwatched: null,
      focus: null,
      page: 3,
      page_size: TUTORIAL_PAGE_SIZE,
    });
    expect(tutorialFeedVariables({ ...EMPTY, show: 'unwatched' })).toMatchObject({ saved: null, unwatched: true });
  });
});

describe('hasTutorialFilters', () => {
  it('is true only when search, topic or language narrows the feed', () => {
    expect(hasTutorialFilters(EMPTY)).toBe(false);
    expect(hasTutorialFilters({ ...EMPTY, focus: 't1' })).toBe(false);
    expect(hasTutorialFilters({ ...EMPTY, search: 'x' })).toBe(true);
    expect(hasTutorialFilters({ ...EMPTY, topic: 'x' })).toBe(true);
    expect(hasTutorialFilters({ ...EMPTY, language: 'en' })).toBe(true);
    expect(hasTutorialFilters({ ...EMPTY, show: 'saved' })).toBe(true);
  });

  it('numbers only what the filter sheet holds', () => {
    expect(tutorialSheetFilterCount(EMPTY)).toBe(0);
    expect(tutorialSheetFilterCount({ ...EMPTY, search: 'x', topic: 'y' })).toBe(0);
    expect(tutorialSheetFilterCount({ ...EMPTY, language: 'en' })).toBe(1);
    expect(tutorialSheetFilterCount({ ...EMPTY, language: 'en', show: 'saved' })).toBe(2);
  });
});

describe('tutorialShareUrl', () => {
  it('points at the Learnings page with the video to bring first', () => {
    expect(tutorialShareUrl('https://example.test', 'abc')).toBe(`https://example.test${TUTORIALS_PATH}?v=abc`);
  });

  it('drops trailing slashes on the origin and encodes the id', () => {
    expect(tutorialShareUrl('https://example.test//', 'a b/c')).toBe(`https://example.test${TUTORIALS_PATH}?v=a%20b%2Fc`);
  });
});

describe('formatTutorialDuration', () => {
  it('reads m:ss under an hour', () => {
    expect(formatTutorialDuration(0)).toBe('0:00');
    expect(formatTutorialDuration(5)).toBe('0:05');
    expect(formatTutorialDuration(125)).toBe('2:05');
    expect(formatTutorialDuration(125.9)).toBe('2:05');
  });

  it('reads h:mm:ss from an hour', () => {
    expect(formatTutorialDuration(3600)).toBe('1:00:00');
    expect(formatTutorialDuration(3725)).toBe('1:02:05');
  });

  it('treats a negative or non-finite length as zero', () => {
    expect(formatTutorialDuration(-30)).toBe('0:00');
    expect(formatTutorialDuration(Number.NaN)).toBe('0:00');
  });
});

describe('withFocusedFirst', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('moves the focused tutorial to the front and keeps the rest in order', () => {
    expect(withFocusedFirst(rows, 'c').map((row) => row.id)).toEqual(['c', 'a', 'b']);
    expect(withFocusedFirst(rows, 'b').map((row) => row.id)).toEqual(['b', 'a', 'c']);
  });

  it('leaves the order alone when nothing is focused, it is already first, or it is not on the page', () => {
    expect(withFocusedFirst(rows, '').map((row) => row.id)).toEqual(['a', 'b', 'c']);
    expect(withFocusedFirst(rows, 'a').map((row) => row.id)).toEqual(['a', 'b', 'c']);
    expect(withFocusedFirst(rows, 'zzz').map((row) => row.id)).toEqual(['a', 'b', 'c']);
    expect(withFocusedFirst([], 'a')).toEqual([]);
  });

  it('returns a new array, never the input', () => {
    expect(withFocusedFirst(rows, 'a')).not.toBe(rows);
  });
});

describe('TUTORIAL_LANGUAGE_OPTIONS', () => {
  it('lists English then Hindi with literal translation keys', () => {
    expect(TUTORIAL_LANGUAGE_OPTIONS).toEqual([
      { value: 'en', labelKey: 'mweb.tutorials.languageEnglish' },
      { value: 'hi', labelKey: 'mweb.tutorials.languageHindi' },
    ]);
  });
});

describe('TUTORIAL_CAPTION_LABEL_KEYS', () => {
  it('names every subtitles choice, off included, with a literal key', () => {
    expect(TUTORIAL_CAPTION_LABEL_KEYS).toEqual({
      en: 'mweb.tutorials.captionsEn',
      hi: 'mweb.tutorials.captionsHi',
      off: 'mweb.tutorials.captionsOff',
    });
  });
});

const item = (over: Partial<TutorialEngagement> = {}): TutorialEngagement => ({
  like_count: 3,
  comment_count: 2,
  view_count: 10,
  share_count: 1,
  save_count: 4,
  helpful_count: 5,
  not_helpful_count: 1,
  watched_by_me: false,
  saved_by_me: false,
  helpful_by_me: null,
  ...over,
});

describe('the language a tutorial is heard in', () => {
  const english = { language: 'en', video_url: 'en.mp4', audio_versions: [{ language: 'hi', video_url: 'hi.mp4' }] };

  it('takes the first wanted language the video has', () => {
    expect(tutorialAudio(english, ['hi', 'en'])).toEqual({ available: ['en', 'hi'], language: 'hi', video_url: 'hi.mp4' });
    expect(tutorialAudio(english, [null, '', 'hi-IN'])).toMatchObject({ language: 'hi' });
    expect(tutorialAudio(english, [null, '', 'en_GB', 'hi'])).toMatchObject({ language: 'en', video_url: 'en.mp4' });
  });

  it('falls back to the language it was recorded in', () => {
    expect(tutorialAudio(english, [null, '', 'ta'])).toMatchObject({ language: 'en', video_url: 'en.mp4' });
    expect(tutorialAudio({ language: 'hi', video_url: 'hi.mp4', audio_versions: [] }, ['en'])).toEqual({ available: ['hi'], language: 'hi', video_url: 'hi.mp4' });
  });

  it('plays the recording itself over a version saved under the same language', () => {
    const twice = { ...english, audio_versions: [{ language: 'en', video_url: 'old.mp4' }] };
    expect(tutorialAudio(twice, ['en'])).toEqual({ available: ['en'], language: 'en', video_url: 'en.mp4' });
  });

  it('steps through the languages and back to the first', () => {
    expect(nextTutorialAudio({ available: ['en', 'hi'], language: 'en' })).toBe('hi');
    expect(nextTutorialAudio({ available: ['en', 'hi'], language: 'hi' })).toBe('en');
  });

  it('reads a saved choice back, and nothing it does not know', () => {
    expect(toTutorialAudioChoice('hi')).toBe('hi');
    for (const junk of ['off', 'ta', null, 7]) expect(toTutorialAudioChoice(junk)).toBeNull();
  });

  it('names every language with a key', () => {
    expect(TUTORIAL_LANGUAGE_LABEL_KEYS).toEqual({ en: 'mweb.tutorials.languageEnglish', hi: 'mweb.tutorials.languageHindi' });
  });

  it('holds two recordings to the same length, once both are known', () => {
    expect(isSameRecordingLength(60, 60 + TUTORIAL_AUDIO_MAX_DRIFT_SEC)).toBe(true);
    expect(isSameRecordingLength(60, 60 - TUTORIAL_AUDIO_MAX_DRIFT_SEC - 1)).toBe(false);
    expect(isSameRecordingLength(0, 60)).toBe(true);
    expect(isSameRecordingLength(60, 0)).toBe(true);
  });
});

describe('playback', () => {
  it('counts a video as started from three seconds in', () => {
    expect(hasStartedTutorial(2.9)).toBe(false);
    expect(hasStartedTutorial(3)).toBe(true);
    expect(hasStartedTutorial(Number.NaN)).toBe(false);
  });

});

describe('tutorialMenu', () => {
  const actions = (entry: TutorialEngagement, options = DEFAULT_TUTORIAL_OPTIONS) =>
    tutorialMenu(entry, options).map((row) => row.action);

  it('offers what Support has switched on, in one order', () => {
    expect(actions(item())).toEqual(['save', 'watched', 'helpful', 'notHelpful', 'insights', 'report']);
    expect(actions(item(), { ...DEFAULT_TUTORIAL_OPTIONS, allow_download: true })).toContain('download');
    const off = { ...DEFAULT_TUTORIAL_OPTIONS, allow_save: false, allow_rating: false, show_insights: false, allow_report: false };
    expect(actions(item(), off)).toEqual(['watched']);
  });

  it('shows the member\'s own choices and closes off what is already done', () => {
    const menu = tutorialMenu(item({ saved_by_me: true, watched_by_me: true, helpful_by_me: false }), DEFAULT_TUTORIAL_OPTIONS);
    const row = (action: string) => menu.find((entry) => entry.action === action);
    expect(row('save')).toMatchObject({ active: true, labelKey: 'mweb.tutorials.menuUnsave' });
    expect(row('watched')).toMatchObject({ active: true, disabled: true, labelKey: 'mweb.tutorials.menuWatched' });
    expect(row('helpful')?.active).toBe(false);
    expect(row('notHelpful')?.active).toBe(true);
    expect(tutorialMenu(item(), DEFAULT_TUTORIAL_OPTIONS).some((entry) => entry.active)).toBe(false);
  });
});

describe('a member\'s own answer', () => {
  it('is taken back by the same tap and switched by the other', () => {
    expect(nextTutorialRating(item(), true)).toBe(true);
    expect(nextTutorialRating(item({ helpful_by_me: true }), true)).toBeNull();
    expect(nextTutorialRating(item({ helpful_by_me: true }), false)).toBe(false);
  });

  it('moves the two counts by exactly that answer', () => {
    expect(withTutorialRating(item(), true)).toEqual({ helpful_by_me: true, helpful_count: 6, not_helpful_count: 1 });
    expect(withTutorialRating(item({ helpful_by_me: true }), false)).toEqual({ helpful_by_me: false, helpful_count: 4, not_helpful_count: 2 });
    expect(withTutorialRating(item({ helpful_by_me: false }), null)).toEqual({ helpful_by_me: null, helpful_count: 5, not_helpful_count: 0 });
    expect(withTutorialRating(item({ helpful_by_me: false, not_helpful_count: 0 }), null).not_helpful_count).toBe(0);
  });

  it('flips a save and its count, never below zero', () => {
    expect(withTutorialSave(item())).toEqual({ saved_by_me: true, save_count: 5 });
    expect(withTutorialSave(item({ saved_by_me: true }))).toEqual({ saved_by_me: false, save_count: 3 });
    expect(withTutorialSave(item({ saved_by_me: true, save_count: 0 })).save_count).toBe(0);
  });
});

describe('tutorialInsightFigures', () => {
  it('lists every public figure of the video', () => {
    expect(tutorialInsightFigures(item()).map((figure) => [figure.key, figure.value])).toEqual([
      ['views', 10],
      ['likes', 3],
      ['comments', 2],
      ['shares', 1],
      ['saves', 4],
      ['helpful', 5],
      ['notHelpful', 1],
    ]);
  });
});
