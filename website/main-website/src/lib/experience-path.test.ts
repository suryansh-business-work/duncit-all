import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { experienceAnswer } from '../../server/experience-page';
import { previewFrameAncestors } from '@duncit/brand/experience-preview';
import { setCacheControl, setSecurityHeaders } from '@duncit/brand/site-server/static-files';
import { experiencePageFrom, isExperienceArea, isPreviewRequest } from './experience-path';

describe('the address of a campaign or occasion page', () => {
  it('names the page and the built shell it is drawn by', () => {
    expect(experiencePageFrom('/campaign/diwali-offer')).toEqual({ kind: 'CAMPAIGN', slug: 'diwali-offer', shell: '/campaign', path: '/campaign/diwali-offer' });
    expect(experiencePageFrom('/occasion/holi-2027/')).toEqual({ kind: 'OCCASION', slug: 'holi-2027', shell: '/occasion', path: '/occasion/holi-2027' });
  });

  it('is nothing for an address the API could never have made', () => {
    for (const path of ['/campaign', '/campaign/', '/campaign/Diwali', '/campaign/a--b', '/campaign/-a', '/campaign/a/b', '/campaign/index.html', '/campaign/%2e%2e', '/blog/a', '/', '/constructor/a']) {
      expect([path, experiencePageFrom(path)]).toEqual([path, null]);
    }
  });

  it('keeps the two folders to itself and nothing else', () => {
    expect(['/campaign', '/campaign/a/b', '/occasion/'].map(isExperienceArea)).toEqual([true, true, true]);
    expect(['/', '/campaigns', '/about', '/toString'].map(isExperienceArea)).toEqual([false, false, false, false]);
  });

  it('knows a preview by its token', () => {
    expect(isPreviewRequest('?wx_preview=tok')).toBe(true);
    expect(isPreviewRequest('a=1&wx_preview=tok')).toBe(true);
    for (const search of ['', '?wx_preview=', '?other=1']) expect(isPreviewRequest(search)).toBe(false);
  });
});

describe('who may frame a preview', () => {
  it('is the Marketing console, and the local one outside production', () => {
    expect(previewFrameAncestors(true)).toBe("frame-ancestors 'self' https://marketing.duncit.com https://staging.marketing.duncit.com");
    expect(previewFrameAncestors(false)).toBe("frame-ancestors 'self' https://marketing.duncit.com https://staging.marketing.duncit.com http://localhost:2015");
  });

  const answer = () => {
    const headers = new Map<string, string>();
    return { headers, setHeader: (name: string, value: string) => headers.set(name, value), hasHeader: (name: string) => headers.has(name) } as never as {
      headers: Map<string, string>;
    } & Parameters<typeof setSecurityHeaders>[0];
  };

  it('is nobody for every other request, which keeps exactly the headers it had', () => {
    const res = answer();
    setSecurityHeaders(res);
    setCacheControl(res, 'no-cache');
    expect(Object.fromEntries(res.headers)).toEqual({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Strict-Transport-Security': 'max-age=31536000',
      'Cache-Control': 'no-cache',
    });
  });

  it('is said in the preview’s own headers, which also keep it out of search engines and caches', () => {
    const res = answer();
    setSecurityHeaders(res, previewFrameAncestors(true));
    setCacheControl(res, 'public, max-age=2592000');
    expect(Object.fromEntries(res.headers)).toEqual({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Strict-Transport-Security': 'max-age=31536000',
      'Content-Security-Policy': previewFrameAncestors(true),
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'no-store',
    });
  });
});

describe('what the server answers a campaign or occasion page with', () => {
  const branding = vi.fn(() => Promise.resolve({ name: 'Duncit', logoUrl: 'https://ik.imagekit.io/duncit/logo.png' }));
  const context = { serverUrl: 'https://api.test', siteUrl: 'https://duncit.com', branding };
  let fetchMock: ReturnType<typeof vi.fn>;
  let asked = 0;

  /** Its own slug every time: the server keeps an answer for a quarter of a minute. */
  const slug = () => {
    asked += 1;
    return `page-${asked}`;
  };
  const reply = (status: number, body: unknown = {}) => fetchMock.mockResolvedValue({ ok: status === 200, status, json: () => Promise.resolve(body) });

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('leaves every other address alone', async () => {
    expect(await experienceAnswer('/about', false, context)).toBe('NONE');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['/campaign', '/occasion/', '/campaign/Nope', '/campaign/index.html'])('is a 404 for %s, which cannot be a page', async (path) => {
    expect(await experienceAnswer(path, false, context)).toBe('MISSING');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is the shell with that page’s card, its own picture wide, and never indexed', async () => {
    reply(200, { title: 'Diwali offer', description: 'Two for one', image: 'https://ik.imagekit.io/duncit/diwali.png' });
    const name = slug();
    const answer = await experienceAnswer(`/campaign/${name}`, false, context);
    expect(fetchMock.mock.calls[0][0]).toBe(`https://api.test/wx/landing?site=MAIN&kind=CAMPAIGN&slug=${name}`);
    if (typeof answer === 'string') throw new Error(answer);
    expect(answer.shell).toBe('/campaign');
    expect(answer.block).toContain('Diwali offer');
    expect(answer.block).toContain('Two for one');
    expect(answer.block).toContain('https://ik.imagekit.io/duncit/diwali.png');
    expect(answer.block).toContain('summary_large_image');
    expect(answer.block).toContain('noindex');
  });

  it('wears the site’s logo when the page has no picture', async () => {
    reply(200, { title: 'Holi', description: 'Colours', image: null });
    const answer = await experienceAnswer(`/occasion/${slug()}`, false, context);
    expect(fetchMock.mock.calls[0][0]).toContain('kind=OCCASION');
    if (typeof answer === 'string') throw new Error(answer);
    expect(answer.shell).toBe('/occasion');
    expect(answer.block).toContain('https://ik.imagekit.io/duncit/logo.png');
    expect(answer.block).not.toContain('summary_large_image');
  });

  it('is a 404 once the API says the page is not live, and asks no more than once for a while', async () => {
    reply(404);
    const path = `/campaign/${slug()}`;
    expect(await experienceAnswer(path, false, context)).toBe('MISSING');
    expect(await experienceAnswer(path, false, context)).toBe('MISSING');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('is the shell as it was built when the API cannot be asked', async () => {
    reply(503);
    expect(await experienceAnswer(`/campaign/${slug()}`, false, context)).toEqual({ shell: '/campaign', block: null });
    fetchMock.mockRejectedValue(new Error('down'));
    expect(await experienceAnswer(`/occasion/${slug()}`, false, context)).toEqual({ shell: '/occasion', block: null });
  });

  it('is the shell for a preview, whatever is live, without asking', async () => {
    expect(await experienceAnswer(`/campaign/${slug()}`, true, context)).toEqual({ shell: '/campaign', block: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
