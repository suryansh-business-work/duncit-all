/** Which recording and which file the <video> plays: languages, qualities and what Auto picks. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  languageCode,
  learningVariants,
  otherVariant,
  pickSource,
  pickVariant,
  readSourceEnvironment,
  rowInLanguage,
  sizeText,
  sourceOptions,
  type LearningVariant,
  type SourceOption,
} from '../src/learning-player/learningSource';
import type { LearningLanguageVersion, LearningRendition, LearningVideo } from '../src/learning-player/types';

/** The server may send a language the generated enum does not know yet: the one honest cast here. */
const wire = (language: string) => language as LearningVideo['language'];

const video = (changes: Partial<LearningVideo> = {}): LearningVideo => ({
  id: 'v1',
  title: 'Intro',
  description: 'About it',
  language: 'en',
  video_url: 'https://cdn.duncit.com/v1.mp4',
  thumbnail_url: 'https://cdn.duncit.com/v1.jpg',
  duration_sec: 120,
  watched_by_me: false,
  audio_versions: [],
  ...changes,
});

const rendition = (label: string, height: number, size_bytes = height * 1000): LearningRendition => ({ label, height, url: `https://cdn.duncit.com/${label}.mp4`, size_bytes });

const hindiRow: LearningLanguageVersion = {
  id: 'v2',
  language: 'hi',
  title: 'परिचय',
  video_url: 'https://cdn.duncit.com/v2.mp4',
  thumbnail_url: 'https://cdn.duncit.com/v2.jpg',
  duration_sec: 130,
  chapters: [{ start_sec: 0, title: 'शुरू' }],
  renditions: [rendition('480p', 480)],
};

describe('languageCode', () => {
  it.each([
    ['en', 'en'],
    ['hi', 'hi'],
    ['hi-IN', 'hi'],
    ['en_US', 'en'],
    ['EN', 'en'],
    ['  hi  ', 'hi'],
  ])('reads %j as %j', (value, code) => {
    expect(languageCode(value)).toBe(code);
  });

  it.each([['fr'], ['hindi'], [''], ['-hi'], [null], [undefined]])('has no language for %j', (value) => {
    expect(languageCode(value)).toBeNull();
  });
});

describe('learningVariants', () => {
  it('is the video itself, as its own timeline, when it has no other recording', () => {
    expect(learningVariants(video())).toEqual<LearningVariant[]>([
      {
        id: 'v1',
        language: 'en',
        title: 'Intro',
        video_url: 'https://cdn.duncit.com/v1.mp4',
        thumbnail_url: 'https://cdn.duncit.com/v1.jpg',
        duration_sec: 120,
        chapters: [],
        renditions: [],
        sameTimeline: false,
      },
    ]);
  });

  it('carries its chapters and renditions, and treats null as none', () => {
    const chapters = [{ start_sec: 0, title: 'Start' }];
    const renditions = [rendition('720p', 720)];
    expect(learningVariants(video({ chapters, renditions }))[0]).toMatchObject({ chapters, renditions });
    expect(learningVariants(video({ chapters: null, renditions: null, language_versions: null }))[0]).toMatchObject({ chapters: [], renditions: [] });
  });

  it('reads the video language by its code, and as English when it is not known', () => {
    expect(learningVariants(video({ language: wire('HI-in') }))[0]?.language).toBe('hi');
    expect(learningVariants(video({ language: wire('ta') }))[0]?.language).toBe('en');
  });

  it('adds each other-language row as its own timeline', () => {
    const variants = learningVariants(video({ language_versions: [hindiRow] }));
    expect(variants).toHaveLength(2);
    expect(variants[1]).toEqual({ ...hindiRow, sameTimeline: false });
  });

  it('skips a language row for a language it already has', () => {
    const sameAsOwn: LearningLanguageVersion = { ...hindiRow, id: 'v3', language: 'en' };
    const second: LearningLanguageVersion = { ...hindiRow, id: 'v4' };
    const variants = learningVariants(video({ language_versions: [sameAsOwn, hindiRow, second] }));
    expect(variants.map((variant) => [variant.id, variant.language])).toEqual([
      ['v1', 'en'],
      ['v2', 'hi'],
    ]);
  });

  it('adds an audio version as the same timeline: the video row, its file, no renditions', () => {
    const own = video({ chapters: [{ start_sec: 5, title: 'Go' }], renditions: [rendition('720p', 720)], audio_versions: [{ language: 'hi', video_url: 'https://cdn.duncit.com/v1-hi.mp4' }] });
    const variants = learningVariants(own);
    expect(variants).toHaveLength(2);
    expect(variants[1]).toEqual({
      id: 'v1',
      language: 'hi',
      title: 'Intro',
      video_url: 'https://cdn.duncit.com/v1-hi.mp4',
      thumbnail_url: 'https://cdn.duncit.com/v1.jpg',
      duration_sec: 120,
      chapters: [{ start_sec: 5, title: 'Go' }],
      renditions: [],
      sameTimeline: true,
    });
  });

  it('reads an audio version language by its code', () => {
    const variants = learningVariants(video({ audio_versions: [{ language: wire('hi-IN'), video_url: 'https://cdn.duncit.com/hi.mp4' }] }));
    expect(variants[1]).toMatchObject({ language: 'hi', sameTimeline: true });
  });

  it('prefers a language row over an audio version of the same language', () => {
    const variants = learningVariants(video({ language_versions: [hindiRow], audio_versions: [{ language: 'hi', video_url: 'https://cdn.duncit.com/v1-hi.mp4' }] }));
    expect(variants).toHaveLength(2);
    expect(variants[1]).toMatchObject({ id: 'v2', sameTimeline: false });
  });

  it('skips an audio version for the video language, a repeat, and a language it does not know', () => {
    const variants = learningVariants(
      video({
        audio_versions: [
          { language: 'en', video_url: 'https://cdn.duncit.com/en.mp4' },
          { language: wire('ta'), video_url: 'https://cdn.duncit.com/ta.mp4' },
          { language: 'hi', video_url: 'https://cdn.duncit.com/hi-1.mp4' },
          { language: 'hi', video_url: 'https://cdn.duncit.com/hi-2.mp4' },
        ],
      }),
    );
    expect(variants.map((variant) => variant.video_url)).toEqual(['https://cdn.duncit.com/v1.mp4', 'https://cdn.duncit.com/hi-1.mp4']);
  });
});

describe('pickVariant and otherVariant', () => {
  const variants = learningVariants(video({ language_versions: [hindiRow] }));
  const [english, hindi] = variants as [LearningVariant, LearningVariant];

  it('picks the first wanted language the video has, in the order wanted', () => {
    expect(pickVariant(variants, ['hi', 'en'])).toBe(hindi);
    expect(pickVariant(variants, ['en', 'hi'])).toBe(english);
  });

  it('skips wanted languages that are empty, unknown or not available', () => {
    expect(pickVariant(variants, [null, undefined, 'fr', 'hi-IN'])).toBe(hindi);
    expect(pickVariant([english], ['hi', 'en'])).toBe(english);
  });

  it('falls back to the video own recording', () => {
    expect(pickVariant(variants, [])).toBe(english);
    expect(pickVariant(variants, ['fr', null])).toBe(english);
  });

  it('gives the other language for the one-tap switch, round and round', () => {
    expect(otherVariant(variants, 'en')).toBe(hindi);
    expect(otherVariant(variants, 'hi')).toBe(english);
  });

  it('gives no other language when the video has one recording or none', () => {
    expect(otherVariant([english], 'en')).toBeNull();
    expect(otherVariant([], 'en')).toBeNull();
  });

  it('starts from the first recording when the current language is not among them', () => {
    expect(otherVariant([hindi, { ...hindi, id: 'v9' }], 'en')).toBe(hindi);
  });
});

describe('sourceOptions', () => {
  const variant = { video_url: 'https://cdn.duncit.com/v1.mp4', renditions: [rendition('480p', 480), rendition('1080p', 1080), rendition('720p', 720)] };

  it('lists the original first, then each copy, best first', () => {
    const options = sourceOptions(variant, 9_000_000);
    expect(options.map((option) => option.label)).toEqual(['', '1080p', '720p', '480p']);
    expect(options[0]).toEqual({ label: '', height: 0, url: 'https://cdn.duncit.com/v1.mp4', size_bytes: 9_000_000, original: true });
    expect(options[1]).toEqual({ label: '1080p', height: 1080, url: 'https://cdn.duncit.com/1080p.mp4', size_bytes: 1_080_000, original: false });
    expect(options.slice(1).every((option) => !option.original)).toBe(true);
  });

  it('does not know the original size unless told, and leaves the renditions in their order', () => {
    expect(sourceOptions(variant)[0]?.size_bytes).toBe(0);
    expect(variant.renditions.map((copy) => copy.label)).toEqual(['480p', '1080p', '720p']);
  });

  it('is only the original when there are no copies', () => {
    expect(sourceOptions({ video_url: 'https://cdn.duncit.com/v1.mp4', renditions: [] })).toHaveLength(1);
  });
});

describe('pickSource', () => {
  const options: SourceOption[] = sourceOptions({ video_url: 'https://cdn.duncit.com/v1.mp4', renditions: [rendition('1080p', 1080), rendition('720p', 720), rendition('480p', 480)] });
  const labelOf = (env: Parameters<typeof pickSource>[2], choice = 'auto') => pickSource(options, choice, env).option.label;

  it('plays a saved quality the video has, whatever the screen and line', () => {
    expect(pickSource(options, '720p', { height: 200, saveData: true })).toEqual({ option: options[2], auto: false });
    expect(pickSource(options, '1080p', { height: 200, downlink: 0.1 }).option.label).toBe('1080p');
  });

  it('goes to Auto when the saved quality is not in this video, or empty', () => {
    expect(pickSource(options, '240p', { height: 400 })).toEqual({ option: options[3], auto: true });
    expect(pickSource(options, '', { height: 400 }).auto).toBe(true);
  });

  it('picks the smallest copy as tall as the screen needs', () => {
    expect(labelOf({ height: 300 })).toBe('480p');
    expect(labelOf({ height: 480 })).toBe('480p');
    expect(labelOf({ height: 481 })).toBe('720p');
    expect(labelOf({ height: 1000 })).toBe('1080p');
  });

  it('counts device pixels, not CSS pixels', () => {
    expect(labelOf({ height: 360, pixelRatio: 2 })).toBe('720p');
    expect(labelOf({ height: 360, pixelRatio: 1 })).toBe('480p');
  });

  it('plays the original when no copy is tall enough', () => {
    expect(pickSource(options, 'auto', { height: 1200 })).toEqual({ option: options[0], auto: true });
    expect(labelOf({ height: 2000, pixelRatio: 2 })).toBe('');
  });

  it('plays the original when the video has no copies', () => {
    const only = sourceOptions({ video_url: 'https://cdn.duncit.com/v1.mp4', renditions: [] });
    expect(pickSource(only, 'auto', { height: 300 })).toEqual({ option: only[0], auto: true });
  });

  it('holds to 480p on a data saver, even on a fast line', () => {
    expect(labelOf({ height: 1000, saveData: true })).toBe('480p');
    expect(labelOf({ height: 1000, saveData: true, downlink: 50 })).toBe('480p');
    expect(labelOf({ height: 1000, saveData: false })).toBe('1080p');
  });

  it.each([
    [0, '480p'],
    [0.5, '480p'],
    [0.99, '480p'],
    [1, '480p'],
    [2.4, '480p'],
    [2.5, '720p'],
    [4.9, '720p'],
    [5, '1080p'],
    [100, '1080p'],
  ])('caps the picture for a line of %d Mbit/s at %s on a tall screen', (downlink, label) => {
    expect(labelOf({ height: 1000, downlink })).toBe(label);
  });

  it('caps a slow line at 360, so a small copy is picked when there is one', () => {
    const withSmall = sourceOptions({ video_url: 'https://cdn.duncit.com/v1.mp4', renditions: [rendition('360p', 360), rendition('720p', 720)] });
    expect(pickSource(withSmall, 'auto', { height: 1000, downlink: 0.5 }).option.label).toBe('360p');
    expect(pickSource(withSmall, 'auto', { height: 1000, downlink: 3 }).option.label).toBe('720p');
  });

  it('does not cap a line whose speed is unknown', () => {
    expect(labelOf({ height: 1000, downlink: undefined })).toBe('1080p');
  });
});

describe('sizeText', () => {
  it.each([
    [1, '1 KB'],
    [512, '1 KB'],
    [1024, '1 KB'],
    [1536, '2 KB'],
    [1024 ** 2, '1.0 MB'],
    [Math.round(12.4 * 1024 ** 2), '12.4 MB'],
    [1024 ** 3, '1.0 GB'],
    [Math.round(1.2 * 1024 ** 3), '1.2 GB'],
  ])('writes %d bytes as %j', (bytes, text) => {
    expect(sizeText(bytes)).toBe(text);
  });

  it.each([[0], [-5], [Number.NaN], [Number.POSITIVE_INFINITY]])('is empty for %d, which is no known size', (bytes) => {
    expect(sizeText(bytes)).toBe('');
  });
});

describe('readSourceEnvironment', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'connection');
  });

  it('reads the pixel ratio, and leaves the line unknown where the browser does not tell it', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    expect(readSourceEnvironment(500)).toEqual({ height: 500, pixelRatio: 2, downlink: undefined, saveData: undefined });
  });

  it('counts a missing pixel ratio as 1', () => {
    vi.stubGlobal('devicePixelRatio', 0);
    expect(readSourceEnvironment(500).pixelRatio).toBe(1);
  });

  it('reads the line speed and the data saver from the Network Information API', () => {
    vi.stubGlobal('devicePixelRatio', 1);
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { downlink: 3.5, saveData: true } });
    expect(readSourceEnvironment(300)).toEqual({ height: 300, pixelRatio: 1, downlink: 3.5, saveData: true });
  });

  it('reads a connection that tells nothing as unknown', () => {
    Object.defineProperty(navigator, 'connection', { configurable: true, value: {} });
    expect(readSourceEnvironment(300)).toMatchObject({ height: 300, downlink: undefined, saveData: undefined });
  });
});

describe('the Original quality', () => {
  const options = sourceOptions({ video_url: 'https://cdn.duncit.com/v1.mp4', renditions: [rendition('720p', 720), rendition('480p', 480)] });

  it('stays the Original when the viewer chose it, whatever the screen and line', () => {
    expect(pickSource(options, 'original', { height: 300, saveData: true })).toEqual({ option: options[0], auto: false });
    expect(pickSource(options, 'original', { height: 1200 }).option.original).toBe(true);
  });

  it('rounds a size to the figure it shows, so no size reads as 1024', () => {
    expect(sizeText(1024 ** 2 - 1)).toBe('1.0 MB');
    expect(sizeText(1024 ** 3 - 1)).toBe('1.0 GB');
    expect(sizeText(1023.4 * 1024)).toBe('1023 KB');
  });
});

describe('rowInLanguage', () => {
  const english = video({ pair_key: 'CRM-001', language_versions: [{ ...hindiRow, description: 'इसके बारे में', playlist: 'बुनियादी' }] });

  it("says the row in the chosen recording's words, keeping its id, files and language", () => {
    const shown = rowInLanguage({ ...english, playlist: 'Basics' }, 'hi');

    expect(shown).toMatchObject({ title: 'परिचय', description: 'इसके बारे में', playlist: 'बुनियादी', thumbnail_url: hindiRow.thumbnail_url, duration_sec: 130 });
    expect(shown).toMatchObject({ id: 'v1', language: 'en', video_url: english.video_url });
  });

  it('keeps the words the version does not carry', () => {
    const shown = rowInLanguage({ ...video({ language_versions: [hindiRow] }), playlist: 'Basics' }, 'hi');

    expect(shown).toMatchObject({ title: 'परिचय', description: 'About it', playlist: 'Basics' });
  });

  it.each(['en', undefined] as const)('is the row itself for %s, its own language or none chosen', (language) => {
    expect(rowInLanguage(english, language)).toBe(english);
  });

  it('is the row itself when the video was recorded in one language only', () => {
    const alone = video();
    expect(rowInLanguage(alone, 'hi')).toBe(alone);
  });
});
