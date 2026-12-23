import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type SiteNavGroup } from './site-data';
let siteData: typeof import('./site-data');

interface FakeResponse {
  ok: boolean;
  json: () => Promise<unknown>;
}

const ok = (data: unknown, errors?: unknown[]): FakeResponse => ({
  ok: true,
  json: async () => ({ data, errors }),
});

const fetchMock = vi.fn();

/**
 * A fresh module per test.
 *
 * site-data keeps a module-level `inFlight` map so a static build makes one
 * request per distinct query however many pages ask for it. Left in place
 * between tests it does the same thing to the suite: only the first call per
 * query reaches `fetch`, and every later test reads the first one's answer
 * instead of its own. Resetting the registry makes each case exercise the
 * code it names.
 */
beforeEach(async () => {
  vi.resetModules();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  siteData = await import('./site-data');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchBranding', () => {
  it('merges the remote branding over the bundled fallback', async () => {
    fetchMock.mockResolvedValue(ok({ branding: { app_name: 'Partners', support_phone: '123' } }));
    const branding = await siteData.fetchBranding();
    expect(branding.app_name).toBe('Partners');
    expect(branding.support_phone).toBe('123');
    expect(branding.support_email).toBe('support@duncit.com');
  });

  it('returns the fallback when the request is not ok', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    expect((await siteData.fetchBranding()).app_name).toBe('Duncit');
  });

  it('returns the fallback when the network throws', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    expect((await siteData.fetchBranding()).app_name).toBe('Duncit');
  });

  it('returns the fallback when the response carries GraphQL errors', async () => {
    fetchMock.mockResolvedValue(ok(null, [{ message: 'boom' }]));
    expect((await siteData.fetchBranding()).app_name).toBe('Duncit');
  });
});

describe('fetchPolicies', () => {
  it('returns the policies from the API', async () => {
    fetchMock.mockResolvedValue(ok({ publicPolicies: [{ id: 'p1', slug: 'terms', title: 'Terms' }] }));
    await expect(siteData.fetchPolicies()).resolves.toEqual([{ id: 'p1', slug: 'terms', title: 'Terms' }]);
  });

  it('returns an empty list when there is no data', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    await expect(siteData.fetchPolicies()).resolves.toEqual([]);
  });

  it('tolerates an empty errors array', async () => {
    fetchMock.mockResolvedValue(ok({ publicPolicies: [] }, []));
    await expect(siteData.fetchPolicies()).resolves.toEqual([]);
  });
});

describe('fetchNavGroups', () => {
  const fallback: SiteNavGroup[] = [{ label: 'Fallback', links: [] }];

  it('queries with this site and groups the links for the area', async () => {
    fetchMock.mockResolvedValue(
      ok({
        publicWebsiteNav: [
          { id: '1', area: 'HEADER', group_label: 'Product', label: 'A', url: '/a', sort_order: 1 },
          { id: '2', area: 'HEADER', group_label: 'Product', label: 'B', url: '/b', sort_order: 2 },
          { id: '3', area: 'HEADER', group_label: '', label: 'C', url: '/c', sort_order: 3 },
          { id: '4', area: 'FOOTER', group_label: 'Legal', label: 'D', url: '/d', sort_order: 4 },
        ],
      }),
    );

    const groups = await siteData.fetchNavGroups('HEADER', fallback);
    expect(groups.map((group) => group.label)).toEqual(['Product', 'More']);
    expect(groups[0].links.map((link) => link.id)).toEqual(['1', '2']);
    expect(groups[1].links.map((link) => link.id)).toEqual(['3']);

    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.variables.site).toBe('PARTNERS');
  });

  it('falls back when no links match the requested area', async () => {
    fetchMock.mockResolvedValue(
      ok({
        publicWebsiteNav: [
          { id: '1', area: 'HEADER', group_label: 'Product', label: 'A', url: '/a', sort_order: 1 },
        ],
      }),
    );
    await expect(siteData.fetchNavGroups('FOOTER', fallback)).resolves.toBe(fallback);
  });

  it('falls back when the request fails', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    await expect(siteData.fetchNavGroups('HEADER', fallback)).resolves.toBe(fallback);
  });
});

describe('the build-time request cache', () => {
  /**
   * A static build renders many pages and every one of them asks for the same
   * branding. Without this they would each POST again, with more chances to hit
   * the fetch timeout, and none of them able to return anything new, because a
   * build is a single moment in time.
   */
  it('asks once per distinct query however many pages want the answer', async () => {
    fetchMock.mockResolvedValue(ok({ branding: { app_name: 'Duncit' } }));

    const [first, second] = await Promise.all([
      siteData.fetchBranding(),
      siteData.fetchBranding(),
    ]);
    const third = await siteData.fetchBranding();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
    expect(third).toEqual(first);
  });

  it('keeps a separate answer per query, not one for the whole build', async () => {
    fetchMock.mockResolvedValue(ok({ branding: { app_name: 'Duncit' }, publicPolicies: [] }));

    await siteData.fetchBranding();
    await siteData.fetchPolicies();

    // Two different questions, two requests: a single cached answer for the
    // build would hand the second caller the first one's data.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('fetchStudioApps', () => {
  const VENUE = {
    studio: 'venue',
    name: 'Venue Studio',
    play_store_url: 'https://play.google.com/store/apps/details?id=com.duncit.venuestudio',
    app_store_url: null,
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns each app with the store pages it is live on', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    fetchMock.mockResolvedValue(ok({ studioApps: [VENUE] }));

    await expect(siteData.fetchStudioApps()).resolves.toEqual([VENUE]);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string) as { query: string };
    expect(body.query).toContain('studioApps');
    expect(warn).not.toHaveBeenCalled();
  });

  it('puts no link behind a store page that is not https', async () => {
    fetchMock.mockResolvedValue(
      ok({ studioApps: [{ ...VENUE, play_store_url: 'javascript:alert(1)', app_store_url: 'http://apps.apple.com/app/id1' }] }),
    );

    const [app] = await siteData.fetchStudioApps();
    expect(app.play_store_url).toBeNull();
    expect(app.app_store_url).toBeNull();
  });

  it('respects an empty list from a reachable API without warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    fetchMock.mockResolvedValue(ok({ studioApps: [] }));

    await expect(siteData.fetchStudioApps()).resolves.toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('leaves the section out and warns in the build log when the read fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    fetchMock.mockRejectedValue(new Error('offline'));

    await expect(siteData.fetchStudioApps()).resolves.toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('studio apps could not be read'));
  });

  it('treats a GraphQL error the same as an unreachable API', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    fetchMock.mockResolvedValue(ok(null, [{ message: 'boom' }]));

    await expect(siteData.fetchStudioApps()).resolves.toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('fetchMcpVideos', () => {
  const row = (id: string, topic = 'partners-mcp') => ({
    id,
    title: `Video ${id}`,
    description: `About ${id}`,
    video_url: `https://cdn.test/${id}.mp4`,
    thumbnail_url: `https://cdn.test/${id}.jpg`,
    topic,
  });
  const cue = { start_ms: 1000, end_ms: 2500, text: 'Open the Partners app' };

  /** Answers each operation by its name; captions by the video they are for. */
  const answerBy = (videos: unknown, captions: Record<string, unknown> = {}) =>
    fetchMock.mockImplementation(async (_url: string, init: { body: string }) => {
      const { query, variables } = JSON.parse(init.body) as { query: string; variables: { owner_id?: string } };
      if (query.includes('PartnersMcpVideos')) return ok(videos);
      const tracks = captions[variables.owner_id ?? ''];
      return tracks instanceof Error ? { ok: false, json: async () => ({}) } : ok({ videoCaptions: tracks ?? [] });
    });

  it('asks every studio app once and keeps only the connecting videos, each once, with their subtitles as WebVTT', async () => {
    answerBy(
      { venue: { rows: [row('slots', 'venue-slots'), row('connect')] }, host: { rows: [row('connect'), row('prompts')] }, club: null },
      { connect: [{ language: 'en', cues: [cue] }, { language: 'hi', cues: [{ ...cue, text: 'पार्टनर्स ऐप खोलें' }] }] }
    );

    const videos = await siteData.fetchMcpVideos();

    expect(videos.map((video) => video.id)).toEqual(['connect', 'prompts']);
    expect(videos[0]).toMatchObject({ title: 'Video connect', description: 'About connect', video_url: 'https://cdn.test/connect.mp4', thumbnail_url: 'https://cdn.test/connect.jpg' });
    expect(videos[0]).not.toHaveProperty('topic');
    expect(videos[0].captions.map((track) => track.language)).toEqual(['en', 'hi']);
    const vtt = decodeURIComponent(videos[0].captions[0].src.replace('data:text/vtt;charset=utf-8,', ''));
    expect(vtt).toBe('WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.500\nOpen the Partners app\n');
    expect(decodeURIComponent(videos[0].captions[1].src)).toContain('पार्टनर्स ऐप खोलें');
    expect(videos[1].captions).toEqual([]);

    const list = JSON.parse(fetchMock.mock.calls[0][1].body as string) as { query: string; variables: unknown };
    expect(list.query.match(/publicAppVideos/g)).toHaveLength(4);
    expect(list.variables).toEqual({ page_size: 50 });
    const asked = fetchMock.mock.calls.slice(1).map((call) => JSON.parse(call[1].body as string).variables.owner_id);
    expect(asked).toEqual(['connect', 'prompts']);
  });

  it('leaves out an empty track and a language the page has no label for', async () => {
    answerBy({ brand: { rows: [row('connect')] } }, { connect: [{ language: 'en', cues: [] }, { language: 'fr', cues: [cue] }, { language: 'hi', cues: [cue] }] });

    const [video] = await siteData.fetchMcpVideos();

    expect(video.captions.map((track) => track.language)).toEqual(['hi']);
  });

  it('keeps the video without subtitles when its subtitles cannot be read', async () => {
    answerBy({ venue: { rows: [row('connect')] } }, { connect: new Error('down') });

    const [video] = await siteData.fetchMcpVideos();

    expect(video.id).toBe('connect');
    expect(video.captions).toEqual([]);
  });

  it('gives no videos, and asks for no subtitles, when none is about connecting', async () => {
    answerBy({ venue: { rows: [row('slots', 'venue-slots')] }, host: { rows: [] } });

    await expect(siteData.fetchMcpVideos()).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives no videos when the API cannot be read or answers with an error', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(siteData.fetchMcpVideos()).resolves.toEqual([]);

    vi.resetModules();
    siteData = await import('./site-data');
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(ok(null, [{ message: 'Learnings are off' }]));
    await expect(siteData.fetchMcpVideos()).resolves.toEqual([]);
  });
});
