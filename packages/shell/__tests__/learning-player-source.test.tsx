/**
 * Which recording and which file the video plays: the languages a video has, the
 * viewer's choice and the page's, the qualities, and the place carried across a
 * new file. The move is announced to the video IN RENDER, before the browser
 * swaps the file and forgets the playhead.
 */
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useLearningSource } from '../src/learning-player/useLearningSource';
import type { LearningLanguageVersion, LearningRendition, LearningVideo } from '../src/learning-player/types';

type Args = Parameters<typeof useLearningSource>[0];

const learning = (over: Partial<LearningVideo> = {}): LearningVideo => ({
  id: 'l1',
  title: 'Set your venue timings',
  description: 'Open hours, breaks and holidays.',
  language: 'en',
  video_url: 'https://cdn.test/l1-en.mp4',
  thumbnail_url: 'https://cdn.test/l1.jpg',
  duration_sec: 100,
  watched_by_me: false,
  audio_versions: [],
  ...over,
});

const HINDI_ROW: LearningLanguageVersion = {
  id: 'l2',
  language: 'hi',
  title: 'Venue timings (Hindi)',
  video_url: 'https://cdn.test/l2-hi.mp4',
  thumbnail_url: 'https://cdn.test/l2.jpg',
  duration_sec: 200,
  chapters: [],
  renditions: [],
};

const RENDITIONS: LearningRendition[] = [
  { label: '1080p', height: 1080, url: 'https://cdn.test/l1-1080.mp4', size_bytes: 900 },
  { label: '480p', height: 480, url: 'https://cdn.test/l1-480.mp4', size_bytes: 300 },
];

/** `currentTime` is where the playhead is when the viewer switches. */
const mount = (over: Partial<Args> = {}, currentTime = 0) => {
  const video = document.createElement('video');
  video.currentTime = currentTime;
  const mocks = { keepPlace: vi.fn(), update: vi.fn(), say: vi.fn(), onLanguageChange: vi.fn() };
  const args: Args = {
    learning: learning({ language_versions: [HINDI_ROW] }),
    videoRef: { current: video },
    loadedDuration: 100,
    prefs: { language: null, quality: 'auto' },
    ...mocks,
    ...over,
  };
  const view = renderHook((props: Args) => useLearningSource(props), { initialProps: args });
  return { args, mocks, video, ...view };
};

describe('useLearningSource — which recording', () => {
  it("lists the languages the video has, its own first, and plays its own by default", () => {
    const { result } = mount();

    expect(result.current.variants.map((variant) => variant.language)).toEqual(['en', 'hi']);
    expect(result.current.variant.id).toBe('l1');
    expect(result.current.source.option.url).toBe('https://cdn.test/l1-en.mp4');
  });

  it('plays the language the viewer saved, over the video\'s own', () => {
    const { result } = mount({ prefs: { language: 'hi', quality: 'auto' } });

    expect(result.current.variant.id).toBe('l2');
    expect(result.current.source.option.url).toBe('https://cdn.test/l2-hi.mp4');
  });

  it('starts in the language the page asked for, and follows the page when it changes', () => {
    const { result, rerender, args } = mount({ language: 'hi' });
    expect(result.current.variant.language).toBe('hi');

    rerender({ ...args, language: 'en' });
    expect(result.current.variant.language).toBe('en');

    rerender({ ...args, language: 'hi' });
    expect(result.current.variant.language).toBe('hi');
  });

  it('carries on at the same chapter and the same fraction of it in the other recording', () => {
    const english = learning({
      chapters: [
        { start_sec: 0, title: 'Intro' },
        { start_sec: 50, title: 'Hours' },
      ],
      language_versions: [
        {
          ...HINDI_ROW,
          chapters: [
            { start_sec: 0, title: 'Parichay' },
            { start_sec: 120, title: 'Ghante' },
          ],
        },
      ],
    });
    const { result, mocks } = mount({ learning: english }, 75);

    act(() => result.current.chooseLanguage('hi'));

    expect(mocks.keepPlace).toHaveBeenCalledTimes(1);
    expect(mocks.keepPlace).toHaveBeenCalledWith(160);
  });

  it('carries on at the same fraction of the whole video when there are no chapters', () => {
    const { result, mocks } = mount({}, 50);

    act(() => result.current.chooseLanguage('hi'));

    expect(mocks.keepPlace).toHaveBeenCalledTimes(1);
    expect(mocks.keepPlace).toHaveBeenCalledWith(100);
  });

  it("uses the length the browser measured when the video does not say how long it is", () => {
    const unstated = learning({ duration_sec: 0, language_versions: [HINDI_ROW] });
    const { result, mocks } = mount({ learning: unstated, loadedDuration: 80 }, 40);

    act(() => result.current.chooseLanguage('hi'));

    // Halfway through the 80 measured seconds is halfway through the 200 s Hindi recording.
    expect(mocks.keepPlace).toHaveBeenCalledWith(100);
  });

  it('starts the other recording from the beginning when there is no video to read the playhead from', () => {
    const { result, mocks } = mount({ videoRef: { current: null } });

    act(() => result.current.chooseLanguage('hi'));

    expect(mocks.keepPlace).toHaveBeenCalledWith(0);
  });

  it('keeps the same second for a voice-over of the same timeline', () => {
    const dubbed = learning({ audio_versions: [{ language: 'hi', video_url: 'https://cdn.test/l1-hi.mp4' }] });
    const { result, mocks } = mount({ learning: dubbed }, 50);

    act(() => result.current.chooseLanguage('hi'));

    expect(result.current.source.option.url).toBe('https://cdn.test/l1-hi.mp4');
    expect(mocks.keepPlace).toHaveBeenCalledWith(50);
  });
});

describe('useLearningSource — choosing a language', () => {
  it('switches, remembers the choice, tells the page, and says so', () => {
    const { result, mocks } = mount();

    act(() => result.current.chooseLanguage('hi'));

    expect(result.current.variant.language).toBe('hi');
    expect(mocks.update).toHaveBeenCalledWith({ language: 'hi' });
    expect(mocks.onLanguageChange).toHaveBeenCalledWith('hi');
    expect(mocks.say).toHaveBeenCalledWith('Now playing in Hindi');
  });

  it('works without a page to tell', () => {
    const { result, mocks } = mount({ onLanguageChange: undefined });

    act(() => result.current.chooseLanguage('hi'));

    expect(result.current.variant.language).toBe('hi');
    expect(mocks.say).toHaveBeenCalledTimes(1);
  });

  it('ignores the language that is already playing, and one the video does not have', () => {
    const { result, mocks } = mount({ learning: learning() });

    act(() => result.current.chooseLanguage('en'));
    act(() => result.current.chooseLanguage('hi'));

    expect(result.current.variant.language).toBe('en');
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.say).not.toHaveBeenCalled();
    expect(mocks.keepPlace).not.toHaveBeenCalled();
  });

  it('toggles to the other language and back again', () => {
    const { result, mocks } = mount();

    act(() => result.current.toggleLanguage());
    expect(result.current.variant.language).toBe('hi');
    expect(mocks.say).toHaveBeenLastCalledWith('Now playing in Hindi');

    act(() => result.current.toggleLanguage());
    expect(result.current.variant.language).toBe('en');
    expect(mocks.say).toHaveBeenLastCalledWith('Now playing in English');
  });

  it('has no other language to toggle to for a video with one', () => {
    const { result, mocks } = mount({ learning: learning() });

    act(() => result.current.toggleLanguage());

    expect(result.current.variant.language).toBe('en');
    expect(mocks.say).toHaveBeenCalledWith('Hindi not available');
    expect(result.current.alternate).toBeUndefined();
    expect(mocks.onLanguageChange).not.toHaveBeenCalled();
  });
});

describe('useLearningSource — which file', () => {
  const withRenditions = learning({ renditions: RENDITIONS, size_bytes: 5000 });

  it('lists the original and then each copy, best first, with their sizes', () => {
    const { result } = mount({ learning: withRenditions });

    expect(result.current.sources.map((option) => option.label)).toEqual(['', '1080p', '480p']);
    expect(result.current.sources[0]?.size_bytes).toBe(5000);
  });

  it('picks, on Auto, the smallest copy that is tall enough for the screen', () => {
    const { result } = mount({ learning: withRenditions });

    expect(result.current.source.option.label).toBe('480p');
    expect(result.current.source.auto).toBe(true);
  });

  it('plays the quality the viewer chose when this video has it, and Auto when it does not', () => {
    const { result, rerender, args } = mount({ learning: withRenditions });

    rerender({ ...args, prefs: { language: null, quality: '1080p' } });
    expect(result.current.source.option.label).toBe('1080p');
    expect(result.current.source.auto).toBe(false);

    rerender({ ...args, prefs: { language: null, quality: '720p' } });
    expect(result.current.source.option.label).toBe('480p');
  });

  it('saves a quality choice', () => {
    const { result, mocks } = mount({ learning: withRenditions });

    act(() => result.current.chooseQuality('1080p'));

    expect(mocks.update).toHaveBeenCalledWith({ quality: '1080p' });
  });

  it('keeps the same second for a new quality of the same recording, once', () => {
    const { rerender, args, mocks } = mount({ learning: withRenditions }, 33);
    expect(mocks.keepPlace).not.toHaveBeenCalled();

    rerender({ ...args, prefs: { language: null, quality: '1080p' } });
    rerender({ ...args, prefs: { language: null, quality: '1080p' } });

    expect(mocks.keepPlace).toHaveBeenCalledTimes(1);
    expect(mocks.keepPlace).toHaveBeenCalledWith(undefined);
  });

  it('knows the size of the original only for the recording that owns it', () => {
    const { result } = mount({ learning: learning({ size_bytes: 5000, language_versions: [HINDI_ROW] }) });
    expect(result.current.sources[0]?.size_bytes).toBe(5000);

    act(() => result.current.chooseLanguage('hi'));

    expect(result.current.sources[0]?.size_bytes).toBe(0);
  });
});
