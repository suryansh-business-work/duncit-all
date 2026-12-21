// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasStartedTutorial } from '@duncit/utils';
import { copy, twoVideos, video } from '../../../lib/__tests__/apps-fixtures';
import { learningHtml } from '../../../lib/apps-render';
import { fakeMedia } from '../../video-player/__tests__/media';
import { startLearning, type LearningDeps } from '../learning';
import type { AppVideo, VideoOptions } from '../queries';
import { saveSession } from '../session';
import { Refusal, settle, stubApi } from './harness';

const URL = 'https://api.test/graphql';
const options = (over: Partial<VideoOptions> = {}) => ({ tutorialOptions: { allow_comments: true, allow_share: true, allow_download: true, allow_save: true, ...over } });
const noComments = { tutorialComments: { rows: [], total: 0, page: 1, has_more: false } };
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  history.replaceState(null, '', '/apps/venue-studio');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = '';
});

function mount(videos: AppVideo[] = twoVideos(), over: Partial<LearningDeps> = {}) {
  document.body.innerHTML = `<section id="learning">${learningHtml({ videos, currentId: videos[0].id, watched: new Set() }, copy.learning)}</section><section data-app-comments hidden><div data-learning-comments></div></section>`;
  const section = document.getElementById('learning') as HTMLElement;
  const reload = vi.fn(async () => videos);
  const signIn = vi.fn(async () => true);
  startLearning(section, videos, { url: URL, appId: 'venue', slug: 'venue-studio', origin: 'https://duncit.test', copy, signIn, reload, ...over });
  const pick = <T extends HTMLElement>(name: string, root: ParentNode = section) => root.querySelector(`[data-learning-${name}]`) as T;
  const media = fakeMedia(section.querySelector('video') as HTMLVideoElement, { duration: 100 });
  const control = (label: string) => section.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
  return { section, pick, media, reload, signIn, control, video: section.querySelector('video') as HTMLVideoElement };
}
const text = (node: HTMLElement) => node.textContent?.trim();

describe('startLearning for a visitor', () => {
  it('opens the video a ?v= link names, with its details, comments and a shareable address', async () => {
    history.replaceState(null, '', '/apps/venue-studio?v=v2');
    const api = stubApi({ SiteTutorialComments: noComments, SiteVideoCaptions: { videoCaptions: [] } });
    const { pick, video: element, control } = mount();
    await settle();
    expect(element.getAttribute('src')).toBe('https://cdn.test/v1.mp4');
    expect(text(pick('title'))).toBe('See payouts');
    expect(text(pick('meta'))).toBe('Video 2 of 2 · 1:02:05');
    expect([text(pick('done')), text(pick('remaining')), text(pick('total'))]).toEqual(['0', '2', '2']);
    expect(text(pick('description'))).toBe('How to accept a slot request.');
    expect(pick('about').textContent).toContain('हिन्दी');
    expect(pick('list').querySelector('[aria-current="true"]')?.getAttribute('data-video-id')).toBe('v2');
    expect(location.search).toBe('?v=v2');
    expect(api.ops()).not.toContain('SiteTutorialOptions');
    expect(api.sent.find((call) => call.op === 'SiteTutorialComments')?.variables.tutorial_id).toBe('v2');
    expect(pick<HTMLButtonElement>('save').hidden).toBe(true);
    expect(control(copy.player.share).hidden).toBe(false);
    expect(control(copy.player.download).hidden).toBe(true);
    expect(pick<HTMLButtonElement>('next').disabled).toBe(true);
  });

  it('moves through the playlist, plays the picked video, and toggles the details', async () => {
    stubApi({ SiteTutorialComments: noComments, SiteVideoCaptions: { videoCaptions: [] } });
    const { pick, video: element } = mount();
    const play = HTMLMediaElement.prototype.play as unknown as ReturnType<typeof vi.fn>;
    expect(play).not.toHaveBeenCalled();
    pick<HTMLButtonElement>('next').click();
    expect(text(pick('title'))).toBe('See payouts');
    expect(location.search).toBe('?v=v2');
    expect(element.play).toHaveBeenCalledTimes(1);
    pick('list').querySelector<HTMLElement>('[data-video-id="v1"] span span')?.click();
    expect(text(pick('title'))).toBe('Accept a slot');
    expect(location.search).toBe('?v=v1');
    pick('list').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(location.search).toBe('?v=v1');
    expect(element.play).toHaveBeenCalledTimes(2);
    const info = pick<HTMLButtonElement>('info');
    info.click();
    expect(pick('about').hidden).toBe(false);
    expect(info.getAttribute('aria-expanded')).toBe('true');
    info.click();
    expect(pick('about').hidden).toBe(true);
    await settle();
  });

  it('plays a video in its other language from the player, and hides the button for one without', async () => {
    const api = stubApi({ SiteTutorialComments: noComments, SiteVideoCaptions: { videoCaptions: [] } });
    const { pick, video: element, control } = mount([video({ audio_versions: [{ language: 'hi', video_url: 'https://cdn.test/v1-hi.mp4' }] }), video({ id: 'v2' })]);
    const english = control('Language: English');
    expect(english.hidden).toBe(false);
    english.click();
    expect(element.getAttribute('src')).toBe('https://cdn.test/v1-hi.mp4');
    expect(control('Language: हिन्दी')).toBe(english);
    pick<HTMLButtonElement>('next').click();
    expect(element.getAttribute('src')).toBe('https://cdn.test/v1.mp4');
    expect(english.hidden).toBe(true);
    await settle();
    expect(api.ops()).toContain('SiteVideoCaptions');
  });

  it('ticks a video watched on the page alone, and stops at the end of the course', async () => {
    const api = stubApi({ SiteTutorialComments: noComments, SiteVideoCaptions: { videoCaptions: [] } });
    const { pick, media, video: element } = mount([video()]);
    element.currentTime = 10;
    element.currentTime = 95;
    expect(text(pick('done'))).toBe('1');
    expect(pick('list').querySelector('.sr-only')?.textContent).toBe(copy.learning.watched);
    expect(pick<HTMLButtonElement>('next').disabled).toBe(true);
    pick<HTMLButtonElement>('next').click();
    media.setDuration(100);
    await settle();
    expect(api.ops().filter((op) => op.startsWith('SiteRecord') || op === 'SiteMarkTutorialWatched')).toEqual([]);
  });

  it('shares the video link without counting it', async () => {
    const api = stubApi({ SiteTutorialComments: noComments, SiteVideoCaptions: { videoCaptions: [] } });
    const share = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, share });
    const { control } = mount();
    control(copy.player.share).click();
    await settle();
    expect(share).toHaveBeenCalledWith({ title: 'Accept a slot', url: 'https://duncit.test/apps/venue-studio?v=v1' });
    expect(api.ops()).not.toContain('SiteRecordTutorialShare');
  });
});

describe('startLearning for a signed-in member', () => {
  beforeEach(() => saveSession('tok', 'Asha'));

  it('counts a play once and a watch once, and loads the member\'s own marks', async () => {
    const api = stubApi({
      SiteTutorialComments: noComments,
      SiteVideoCaptions: { videoCaptions: [] },
      SiteTutorialOptions: options(),
      SiteRecordTutorialPlay: { recordTutorialPlay: { count: 1 } },
      SiteMarkTutorialWatched: { markTutorialWatched: { watched: true } },
    });
    const fresh = [video({ saved_by_me: true }), video({ id: 'v2', watched_by_me: true })];
    const { pick, video: element, reload } = mount(twoVideos(), { reload: vi.fn(async () => fresh) });
    await settle();
    expect(reload).not.toHaveBeenCalled();
    expect(text(pick('done'))).toBe('1');
    expect(pick<HTMLButtonElement>('save').getAttribute('aria-pressed')).toBe('true');
    expect([hasStartedTutorial(1), hasStartedTutorial(10)]).toEqual([false, true]);
    element.currentTime = 1;
    await settle();
    expect(api.ops()).not.toContain('SiteRecordTutorialPlay');
    element.currentTime = 10;
    element.currentTime = 11;
    element.currentTime = 95;
    element.currentTime = 96;
    await settle();
    expect(api.ops().filter((op) => op === 'SiteRecordTutorialPlay')).toHaveLength(1);
    expect(api.ops().filter((op) => op === 'SiteMarkTutorialWatched')).toHaveLength(1);
    expect(text(pick('done'))).toBe('2');
  });

  it('saves and unsaves, and says when saving failed', async () => {
    let saved = true;
    stubApi({
      SiteTutorialComments: noComments,
      SiteVideoCaptions: { videoCaptions: [] },
      SiteTutorialOptions: options(),
      SiteToggleTutorialSave: () => {
        const reply = { toggleTutorialSave: { saved } };
        saved = !saved;
        return reply;
      },
    });
    const { pick } = mount();
    await settle();
    const save = pick<HTMLButtonElement>('save');
    expect(save.hidden).toBe(false);
    expect(save.textContent).toBe(copy.learning.save);
    save.click();
    await settle();
    expect(save.getAttribute('aria-pressed')).toBe('true');
    expect(save.textContent).toBe(copy.learning.saved);
    expect(save.querySelector('i')?.className).toContain('fa-solid');
    save.click();
    await settle();
    expect(save.getAttribute('aria-pressed')).toBe('false');
    stubApi({ SiteToggleTutorialSave: new Refusal('nope') });
    save.click();
    await settle();
    expect(document.querySelector('[data-toast]')?.textContent).toBe(copy.learning.saveFailed);
  });

  it('downloads when allowed, and says when the download failed', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    stubApi({
      SiteTutorialComments: noComments,
      SiteVideoCaptions: { videoCaptions: [] },
      SiteTutorialOptions: options(),
      SiteDownloadTutorial: { downloadTutorial: { url: 'https://cdn.test/v1.mp4', file_name: 'v1.mp4' } },
    });
    const { control } = mount();
    await settle();
    control(copy.player.download).click();
    await settle();
    expect(click).toHaveBeenCalledTimes(1);
    stubApi({ SiteDownloadTutorial: new Refusal('nope') });
    control(copy.player.download).click();
    await settle();
    expect(document.querySelector('[data-toast]')?.textContent).toBe(copy.downloadFailed);
    expect(warn).toHaveBeenCalledWith('video not downloaded', expect.any(Error));
  });

  it('counts a share only once the link went somewhere', async () => {
    const api = stubApi({ SiteTutorialComments: noComments, SiteVideoCaptions: { videoCaptions: [] }, SiteTutorialOptions: options(), SiteRecordTutorialShare: { recordTutorialShare: { count: 1 } } });
    const share = vi.fn().mockRejectedValueOnce(new DOMException('cancel', 'AbortError')).mockResolvedValueOnce(undefined);
    vi.stubGlobal('navigator', { ...navigator, share });
    const { control } = mount();
    await settle();
    control(copy.player.share).click();
    await settle();
    expect(api.ops()).not.toContain('SiteRecordTutorialShare');
    control(copy.player.share).click();
    await settle();
    expect(api.sent.find((call) => call.op === 'SiteRecordTutorialShare')?.variables).toEqual({ tutorial_id: 'v1' });
  });

  it('follows what the admin switched off', async () => {
    stubApi({ SiteTutorialComments: noComments, SiteVideoCaptions: { videoCaptions: [] }, SiteTutorialOptions: options({ allow_comments: false, allow_share: false, allow_download: false, allow_save: false }) });
    const { pick, control } = mount();
    await settle();
    expect(pick<HTMLButtonElement>('save').hidden).toBe(true);
    expect(control(copy.player.share).hidden).toBe(true);
    expect(control(copy.player.download).hidden).toBe(true);
    expect(pick('comments', document).textContent).toContain(copy.comments.closed);
  });

  it('keeps the visitor defaults when the options or the marks could not be loaded', async () => {
    stubApi({ SiteTutorialComments: noComments, SiteVideoCaptions: { videoCaptions: [] }, SiteTutorialOptions: new Refusal('down') });
    const { pick, control } = mount(twoVideos(), { reload: vi.fn(async () => Promise.reject(new Error('down'))) });
    await settle();
    expect(warn).toHaveBeenCalledWith('video options not loaded', expect.any(Error));
    expect(warn).toHaveBeenCalledWith('video flags not reloaded', expect.any(Error));
    expect(control(copy.player.share).hidden).toBe(false);
    expect(control(copy.player.download).hidden).toBe(true);
    expect(pick<HTMLButtonElement>('save').hidden).toBe(true);
  });
});

describe('signing in from the comments', () => {
  it('reloads the member\'s marks and the comments', async () => {
    const api = stubApi({ SiteTutorialComments: noComments, SiteVideoCaptions: { videoCaptions: [] }, SiteTutorialOptions: options() });
    const fresh = [video({ watched_by_me: true }), video({ id: 'v2' })];
    const reload = vi.fn(async () => fresh);
    const signIn = vi.fn(async () => {
      saveSession('tok', 'Asha');
      return true;
    });
    const { pick } = mount(twoVideos(), { reload, signIn });
    await settle();
    (pick('comments', document).querySelector('button') as HTMLButtonElement).click();
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(text(pick('done'))).toBe('1');
    expect(api.ops().filter((op) => op === 'SiteTutorialComments')).toHaveLength(2);
    expect(pick<HTMLButtonElement>('save').hidden).toBe(false);
  });
});
