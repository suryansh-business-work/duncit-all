// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BrandSocialLink } from '@duncit/utils';
import { refreshSocialLinks, renderSocialLinks } from '../src/social-links-dom';
import type { SocialLinksCopy } from '../src/social-links-view';

const GRAPHQL = 'https://api.test/graphql';

const copy: SocialLinksCopy = {
  FACEBOOK: { label: 'Facebook (opens in a new tab)', tooltip: 'Follow Duncit on Facebook' },
  YOUTUBE: { label: 'YouTube (opens in a new tab)', tooltip: 'Follow Duncit on YouTube' },
};

const facebook: BrandSocialLink = { platform: 'FACEBOOK', url: 'https://facebook.com/duncitapp', tooltip: '' };
const youtube: BrandSocialLink = { platform: 'YOUTUBE', url: 'https://www.youtube.com/@duncit', tooltip: 'Watch our pods' };

/** The markup SocialLinks.astro builds: one baked Facebook link. */
function row(graphqlUrl: string | null = GRAPHQL, withList = true): string {
  const graphql = graphqlUrl === null ? '' : ` data-graphql="${graphqlUrl}"`;
  const list = withList
    ? `<ul data-social-links-list><li><a href="https://facebook.com/duncitapp">baked</a></li></ul>`
    : '';
  return `<div data-social-links${graphql} data-copy='${JSON.stringify(copy)}'><h3>Follow Duncit</h3>${list}</div>`;
}

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-social-links]')];
const anchors = (root: HTMLElement) => [...root.querySelectorAll('a')];

afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('renderSocialLinks', () => {
  it('draws each profile as a new-tab link with its accessible name, hover text and brand mark', () => {
    document.body.innerHTML = row();
    const [root] = rows();

    renderSocialLinks(root, [facebook, youtube]);

    const [first, second] = anchors(root);
    expect(first.getAttribute('href')).toBe('https://facebook.com/duncitapp');
    expect(first.target).toBe('_blank');
    expect(first.rel).toBe('noopener noreferrer');
    expect(first.title).toBe('Follow Duncit on Facebook');
    expect(first.textContent).toBe('Facebook (opens in a new tab)');
    expect(first.querySelector('i')?.className).toBe('fa-brands fa-facebook-f');
    expect(first.querySelector('i')?.getAttribute('aria-hidden')).toBe('true');
    expect(first.querySelector('span')?.className).toBe('social-links-sr');
    expect(second.title).toBe('Watch our pods');
    expect(root.querySelectorAll('li')).toHaveLength(2);
    expect(root.hidden).toBe(false);
  });

  it('hides the whole row, heading included, when no profile is switched on', () => {
    document.body.innerHTML = row();
    const [root] = rows();

    renderSocialLinks(root, []);

    expect(anchors(root)).toHaveLength(0);
    expect(root.hidden).toBe(true);
  });

  it('shows a hidden row again once a profile is switched on', () => {
    document.body.innerHTML = row();
    const [root] = rows();
    root.hidden = true;

    renderSocialLinks(root, [youtube]);

    expect(root.hidden).toBe(false);
  });

  it('names a network by its id when the row carries no copy', () => {
    document.body.innerHTML = `<div data-social-links><ul data-social-links-list></ul></div>`;
    const [root] = rows();

    renderSocialLinks(root, [facebook]);

    expect(anchors(root)[0].textContent).toBe('FACEBOOK');
  });

  it('leaves a row without a list alone', () => {
    document.body.innerHTML = row(GRAPHQL, false);
    const [root] = rows();

    renderSocialLinks(root, []);

    expect(root.hidden).toBe(false);
  });
});

describe('refreshSocialLinks', () => {
  it("replaces the built list with the server's", async () => {
    document.body.innerHTML = row();
    const fetchLinks = vi.fn().mockResolvedValue([youtube]);

    await refreshSocialLinks(document, fetchLinks);

    expect(fetchLinks).toHaveBeenCalledWith(GRAPHQL);
    expect(anchors(rows()[0]).map((a) => a.getAttribute('href'))).toEqual(['https://www.youtube.com/@duncit']);
  });

  it('keeps the built list when the server does not answer', async () => {
    document.body.innerHTML = row();

    await refreshSocialLinks(document, vi.fn().mockResolvedValue(null));

    const [root] = rows();
    expect(anchors(root).map((a) => a.textContent)).toEqual(['baked']);
    expect(root.hidden).toBe(false);
  });

  it('hides the row when Marketing switched every profile off', async () => {
    document.body.innerHTML = row();

    await refreshSocialLinks(document, vi.fn().mockResolvedValue([]));

    expect(rows()[0].hidden).toBe(true);
  });

  it('asks each endpoint once for every row that names it, and skips rows that name none', async () => {
    document.body.innerHTML = row() + row() + row('https://other.test/graphql') + row(null);
    const fetchLinks = vi.fn().mockResolvedValue([youtube]);

    await refreshSocialLinks(document, fetchLinks);

    expect(fetchLinks.mock.calls).toEqual([[GRAPHQL], ['https://other.test/graphql']]);
    const [a, b, c, untouched] = rows();
    for (const root of [a, b, c]) expect(anchors(root)[0].getAttribute('href')).toBe('https://www.youtube.com/@duncit');
    expect(anchors(untouched)[0].textContent).toBe('baked');
  });

  it('reads the whole document and the shared fetch by default', async () => {
    document.body.innerHTML = row();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: { brandSocialLinks: [youtube] } }) });
    vi.stubGlobal('fetch', fetchMock);

    await refreshSocialLinks();

    expect(fetchMock).toHaveBeenCalledWith(GRAPHQL, expect.objectContaining({ method: 'POST' }));
    expect(anchors(rows()[0])[0].title).toBe('Watch our pods');
  });
});
