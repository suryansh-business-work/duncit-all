// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copy, video } from '../../../lib/__tests__/apps-fixtures';
import { fakeMedia } from '../../video-player/__tests__/media';
import { bootExplainers, startExplainers } from '../explainer-videos';
import { settle, stubApi } from './harness';

const first = video({ id: 'v1', title: 'Run your venue', description: 'The whole venue in one app', video_url: 'https://cdn.test/v1.mp4' });
const second = video({ id: 'v2', title: 'Table QR', description: 'Guests order from the table', video_url: 'https://cdn.test/v2.mp4' });

function page(videos = [first, second], extra = ''): HTMLElement {
  const data = JSON.stringify({ videos, copy: copy.player });
  document.body.innerHTML = `
    <section data-explainers data-graphql-url="https://api.test/graphql">
      <div data-explainer-player><video controls></video></div>
      <h3 data-explainer-title></h3><p data-explainer-text></p>
      <button data-explainer-video="v1">1</button><button data-explainer-video="v2">2</button><button data-explainer-video="gone">3</button>
      <script type="application/json" data-explainers-data>${data}</script>${extra}
    </section>`;
  return document.querySelector('[data-explainers]') as HTMLElement;
}

const entry = (id: string) => document.querySelector(`[data-explainer-video="${id}"]`) as HTMLButtonElement;
let scroll: ReturnType<typeof vi.fn>;

beforeEach(() => {
  stubApi({ SiteVideoCaptions: { videoCaptions: [] } });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('explainer videos', () => {
  it('loads the first video without playing it and marks it as the current entry', async () => {
    startExplainers(page());
    await settle();
    const player = document.querySelector('video') as HTMLVideoElement;
    expect(player.getAttribute('src')).toBe(first.video_url);
    expect(player.paused).toBe(true);
    expect(document.querySelector('[data-explainer-title]')?.textContent).toBe('Run your venue');
    expect(document.querySelector('[data-explainer-text]')?.textContent).toBe('The whole venue in one app');
    expect(entry('v1').getAttribute('aria-current')).toBe('true');
    expect(entry('v2').hasAttribute('aria-current')).toBe(false);
  });

  it('plays the picked video, moves the current mark and brings the player into view', async () => {
    startExplainers(page());
    const media = fakeMedia(document.querySelector('video') as HTMLVideoElement, { duration: 60 });
    entry('v2').click();
    await settle();
    expect((document.querySelector('video') as HTMLVideoElement).getAttribute('src')).toBe(second.video_url);
    expect(media.play).toHaveBeenCalled();
    expect(document.querySelector('[data-explainer-title]')?.textContent).toBe('Table QR');
    expect(entry('v2').getAttribute('aria-current')).toBe('true');
    expect(entry('v1').hasAttribute('aria-current')).toBe(false);
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' });
  });

  it('asks for the subtitles of each video it loads', async () => {
    const api = stubApi({ SiteVideoCaptions: { videoCaptions: [] } });
    startExplainers(page());
    await settle();
    expect(api.sent[0].variables).toEqual({ owner_kind: 'TUTORIAL', owner_id: 'v1' });
  });

  it('ignores an entry whose video is not in the list', async () => {
    startExplainers(page());
    const media = fakeMedia(document.querySelector('video') as HTMLVideoElement);
    entry('gone').click();
    await settle();
    expect(media.play).not.toHaveBeenCalled();
    expect(entry('v1').getAttribute('aria-current')).toBe('true');
  });

  it('still plays when the page has no title or description lines', async () => {
    const root = page();
    root.querySelector('[data-explainer-title]')?.remove();
    root.querySelector('[data-explainer-text]')?.remove();
    startExplainers(root);
    await settle();
    expect((document.querySelector('video') as HTMLVideoElement).getAttribute('src')).toBe(first.video_url);
  });

  it('leaves the page alone without a player, without data, or with no videos', () => {
    const noPlayer = page();
    noPlayer.querySelector('[data-explainer-player]')?.remove();
    startExplainers(noPlayer);
    expect(document.querySelector('[data-explainer-title]')?.textContent).toBe('');

    const noData = page();
    noData.querySelector('[data-explainers-data]')?.remove();
    startExplainers(noData);
    expect(document.querySelector('video')?.getAttribute('src')).toBeNull();

    startExplainers(page([]));
    expect(document.querySelector('video')?.getAttribute('src')).toBeNull();
  });

  it('starts every explainers section on the page, reading the API address from it', async () => {
    const root = page();
    delete root.dataset.graphqlUrl;
    bootExplainers();
    await settle();
    expect((document.querySelector('video') as HTMLVideoElement).getAttribute('src')).toBe(first.video_url);
  });
});
