// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appPage, copy, twoVideos } from '../../../lib/__tests__/apps-fixtures';
import { DATA_ID, learningHtml, pageSlots } from '../../../lib/apps-render';
import { bootAppPage, pageJson } from '../page';
import type { AppPageData, AppVideo } from '../queries';
import { OTP_DIALOG, copyScript } from './dom-fixtures';
import { Refusal, settle, stubApi } from './harness';

const URL = 'https://api.test/graphql';
const ATTRS = `data-app-id="venue" data-app-slug="venue-studio" data-app-name="Venue Studio" data-graphql-url="${URL}" data-origin="https://duncit.test/" data-app-feature="/apps/venue/feature.webp"`;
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
  document.body.innerHTML = '';
});

interface Built {
  attrs?: string;
  data?: string;
  promo?: string;
  slot?: string;
  parts?: boolean;
}
function build({ attrs = ATTRS, data = 'null', promo = 'Drawn phone', slot = learningHtml('loading', copy.learning), parts = true }: Built = {}): HTMLElement {
  const shell = parts ? `<p data-app-slot="tagline">Built tagline</p><ul data-app-slot="highlights"><li>Built feature</li></ul><dl data-app-slot="stats"></dl><div data-app-slot="promo">${promo}</div><div data-app-slot="about"></div><div data-app-slot="screens"></div>` : '';
  document.body.innerHTML = `<div id="root" ${attrs}>${shell}<section data-app-learning><div data-app-slot="learning">${slot}</div></section><section data-app-comments hidden><div data-learning-comments></div></section></div>${OTP_DIALOG}${copyScript()}<script type="application/json" id="${DATA_ID}">${data}</script>`;
  return document.getElementById('root') as HTMLElement;
}
const answers = (page: AppPageData | null | Refusal, videos: AppVideo[] | Refusal) => ({
  SiteAppPage: page instanceof Refusal ? page : { publicAppPage: page },
  SiteAppVideos: videos instanceof Refusal ? videos : { publicAppVideos: { rows: videos, total: videos.length, total_views: 0 } },
  SiteTutorialComments: noComments,
  SiteVideoCaptions: { videoCaptions: [] },
});
const q = (root: ParentNode, selector: string) => root.querySelector(selector) as HTMLElement;

describe('pageJson', () => {
  it('reads an embedded JSON script, and gives null for a missing or empty one', () => {
    document.body.innerHTML = '<script type="application/json" id="a">{"x":1}</script><script type="application/json" id="b">  </script>';
    expect(pageJson<{ x: number }>('a')).toEqual({ x: 1 });
    expect(pageJson('b')).toBeNull();
    expect(pageJson('missing')).toBeNull();
  });
});

describe('bootAppPage', () => {
  it('starts on what the server drew, without asking the API for it again', async () => {
    const page = appPage();
    const videos = twoVideos();
    const root = build({
      data: JSON.stringify({ page, videos }),
      promo: pageSlots(page, { name: 'Venue Studio', feature: '' }, copy).promo,
      slot: learningHtml({ videos, currentId: 'v1', watched: new Set() }, copy.learning),
    });
    const api = stubApi(answers(null, []));
    await bootAppPage(root);
    await settle();
    expect(api.ops()).not.toContain('SiteAppPage');
    expect(api.ops()).not.toContain('SiteAppVideos');
    expect(q(root, '[data-app-slot="tagline"]').textContent).toBe('Built tagline');
    expect(q(root, '[data-app-promo-player] video').getAttribute('src')).toBe(page.promo_video_url);
    expect(root.querySelector('[data-app-promo-player] [aria-label="Video player: Venue Studio"]')).not.toBeNull();
    expect(q(root, '[data-learning-title]').textContent).toBe('Accept a slot');
    expect(api.sent.find((call) => call.op === 'SiteTutorialComments')?.variables.tutorial_id).toBe('v1');
  });

  it('asks the API and draws the page itself when the server could not', async () => {
    history.replaceState(null, '', '/apps/venue-studio?v=v2');
    const root = build();
    const api = stubApi(answers(appPage(), twoVideos()));
    await bootAppPage(root);
    await settle();
    expect(api.sent.find((call) => call.op === 'SiteAppVideos')?.variables).toEqual({ app_id: 'venue', page: 1, page_size: 50 });
    expect(q(root, '[data-app-slot="tagline"]').textContent).toBe('Your venue, booked.');
    expect(q(root, '[data-app-slot="highlights"]').textContent).toContain('Track <payouts>');
    expect(q(root, '[data-app-slot="about"]').textContent).toContain('Run slots & payouts.');
    expect(q(root, '[data-app-slot="screens"] img').getAttribute('src')).toBe('https://cdn.test/s1.webp');
    expect(q(root, '[data-app-slot="stats"]').textContent).toContain('Learning videos2');
    expect(root.textContent).not.toContain('Drawn phone');
    expect(q(document, '[data-app-comments]').hidden).toBe(false);
    expect(q(root, '[data-learning-title]').textContent).toBe('See payouts');
    expect(q(root, '[data-learning-list] [aria-current="true"]').dataset.videoId).toBe('v2');
  });

  it('shares the app page from the promo player, which shows the feature graphic when the portal has no poster', async () => {
    const share = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, share });
    const root = build();
    stubApi(answers(appPage({ promo_thumbnail_url: '' }), []));
    await bootAppPage(root);
    expect(q(root, '[data-app-promo-player] video').getAttribute('poster')).toBe('/apps/venue/feature.webp');
    q(root, `[data-app-promo-player] button[aria-label="${copy.player.share}"]`).click();
    await settle();
    expect(share).toHaveBeenCalledWith({ title: 'Venue Studio', url: 'https://duncit.test/apps/venue-studio' });
  });

  it('keeps the built words where the portal left them blank, and says there are no videos yet', async () => {
    const root = build();
    const api = stubApi(answers(appPage({ tagline: '', highlights: [], promo_video_url: '' }), []));
    await bootAppPage(root);
    await settle();
    expect(q(root, '[data-app-slot="tagline"]').textContent).toBe('Built tagline');
    expect(q(root, '[data-app-slot="highlights"]').textContent).toBe('Built feature');
    expect(root.querySelector('[data-app-promo-player] video')).toBeNull();
    expect(q(root, '[data-app-learning-empty]').textContent).toBe(copy.learning.empty);
    expect(q(root, '[data-app-learning]').hidden).toBe(false);
    expect(api.ops()).not.toContain('SiteTutorialComments');
  });

  it('leaves the built page and hides Learning when the API is down', async () => {
    const root = build();
    stubApi(answers(new Refusal('down'), new Refusal('down')));
    await bootAppPage(root);
    expect(warn).toHaveBeenCalledWith('app page not loaded', expect.any(Error));
    expect(warn).toHaveBeenCalledWith('learning videos not loaded', expect.any(Error));
    expect(q(root, '[data-app-slot="tagline"]').textContent).toBe('Built tagline');
    expect(q(root, '[data-app-learning]').hidden).toBe(true);
  });

  it('copes with a page that has no app details or page parts', async () => {
    const root = build({ attrs: '', parts: false });
    const api = stubApi(answers(appPage(), []));
    await bootAppPage(root);
    await settle();
    expect(api.fetchMock.mock.calls[0][0]).toBe('');
    expect(api.sent[0].variables).toEqual({ app_id: '' });
    expect(root.querySelector('[data-app-slot="promo"]')).toBeNull();
    expect(q(root, '[data-app-learning-empty]')).not.toBeNull();
  });
});

describe('bootAppPage after a sign-in', () => {
  it('asks the API for the member\'s own marks on the videos the server drew', async () => {
    const page = appPage({ promo_video_url: '' });
    const videos = twoVideos();
    const root = build({ data: JSON.stringify({ page, videos }), slot: learningHtml({ videos, currentId: 'v1', watched: new Set() }, copy.learning) });
    const api = stubApi({
      ...answers(page, [videos[0], { ...videos[1], watched_by_me: true }]),
      SiteTutorialOptions: { tutorialOptions: { allow_comments: true, allow_share: true, allow_download: false, allow_save: true } },
      SiteRequestLoginOtp: { requestLoginOtp: { ok: true, registered: true, sent: true, resend_after_seconds: 0 } },
      SiteLoginWithOtp: { loginWithOtp: { token: 'tok', user: { user_id: 'u1', first_name: 'Asha' } } },
    });
    await bootAppPage(root);
    q(root, '[data-learning-comments] button').click();
    const phone = document.getElementById('otpPhone') as HTMLInputElement;
    phone.value = '9876543210';
    (document.querySelector('[data-otp-phone]') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    (document.getElementById('otpCode') as HTMLInputElement).value = '123456';
    (document.querySelector('[data-otp-code]') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
    await settle(12);
    expect(api.sent.find((call) => call.op === 'SiteAppVideos')?.variables).toEqual({ app_id: 'venue', page: 1, page_size: 50 });
    expect(q(root, '[data-learning-done]').textContent).toBe('1');
    expect(localStorage.getItem('duncit_web_token')).toBe('tok');
    localStorage.clear();
  });
});
