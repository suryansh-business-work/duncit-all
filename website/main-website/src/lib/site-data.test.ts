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
 * A FRESH module per test.
 *
 * site-data keeps a module-level `inFlight` map so a static build makes one
 * request per distinct query however many pages ask for it. Left in place
 * between tests it does the same thing to the suite: only the first call per
 * query reaches `fetch`, and every later test reads the first one's answer
 * instead of its own. Resetting the registry is what makes each case
 * exercise the code it names.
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
    fetchMock.mockResolvedValue(ok({ branding: { app_name: 'Duncit Home', support_phone: '123' } }));
    const branding = await siteData.fetchBranding();
    expect(branding.app_name).toBe('Duncit Home');
    expect(branding.support_phone).toBe('123');
    // The default support email comes from the site's url config.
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

  it('queries the given site and groups the links for the area', async () => {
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

    const groups = await siteData.fetchNavGroups('MAIN', 'HEADER', fallback);
    expect(groups.map((group) => group.label)).toEqual(['Product', 'More']);
    expect(groups[0].links.map((link) => link.id)).toEqual(['1', '2']);
    expect(groups[1].links.map((link) => link.id)).toEqual(['3']);

    // The site is a parameter here (this site drives every marketing site's nav).
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.variables.site).toBe('MAIN');
  });

  it('falls back when no links match the requested area', async () => {
    fetchMock.mockResolvedValue(
      ok({
        publicWebsiteNav: [
          { id: '1', area: 'HEADER', group_label: 'Product', label: 'A', url: '/a', sort_order: 1 },
        ],
      }),
    );
    await expect(siteData.fetchNavGroups('PARTNERS', 'FOOTER', fallback)).resolves.toBe(fallback);
  });

  it('falls back when the request fails', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    await expect(siteData.fetchNavGroups('ADS', 'HEADER', fallback)).resolves.toBe(fallback);
  });
});

describe('fetchGrievanceOfficer', () => {
  it('returns the officer once they have a name against them', async () => {
    const officer = {
      name: 'Asha Rao',
      email: 'grievance@duncit.com',
      phone: '+91 9876543210',
      address: 'Bengaluru',
    };
    fetchMock.mockResolvedValue(ok({ grievanceOfficer: officer }));

    await expect(siteData.fetchGrievanceOfficer()).resolves.toEqual(officer);
  });

  /**
   * A row exists from the Legal portal's first save, so the record being there
   * is not the same as the officer being published. The name is what says
   * somebody has been appointed.
   */
  it('treats a row with no name as nobody appointed yet', async () => {
    fetchMock.mockResolvedValue(
      ok({ grievanceOfficer: { name: '', email: '', phone: '', address: '' } }),
    );

    await expect(siteData.fetchGrievanceOfficer()).resolves.toBeNull();
  });

  it('answers null when the request fails, rather than breaking the build', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });

    await expect(siteData.fetchGrievanceOfficer()).resolves.toBeNull();
  });
});

describe('fetchLegalInfo', () => {
  it('returns the company as the Legal portal saved it, blanks included', async () => {
    fetchMock.mockResolvedValue(ok({ legalInfo: { legal_name: 'Duncit', gstin: '' } }));
    await expect(siteData.fetchLegalInfo()).resolves.toEqual({ legal_name: 'Duncit', gstin: '' });
  });

  it('answers null when the request fails, rather than breaking the build', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    await expect(siteData.fetchLegalInfo()).resolves.toBeNull();
  });
});

describe('the build-time request cache', () => {
  /**
   * A static build renders many pages and every one of them asks for the same
   * branding. Without this they would each POST again, each one another chance
   * to hit the fetch timeout, and none of them able to return anything new, because a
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

  it('asks again for the same query with different variables', async () => {
    const fallback: SiteNavGroup[] = [{ label: 'Fallback', links: [] }];
    fetchMock.mockResolvedValue(ok({ publicWebsiteNav: [] }));

    await siteData.fetchNavGroups('MAIN', 'HEADER', fallback);
    await siteData.fetchNavGroups('ADS', 'HEADER', fallback);

    // Keyed on the variables too, or every site would render the first one's nav.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('fetchVenuePlans', () => {
  it('serves the prices the Venues console saved, in plan order', async () => {
    const smart = { plan: 'SMART', annual_price_paise: 1_199_900, gst_pct: 18, live_features: ['venue_smart_pos'], on_sale: true };
    const free = { plan: 'FREE', annual_price_paise: 0, gst_pct: 18, live_features: [], on_sale: true };
    fetchMock.mockResolvedValue(ok({ venuePlans: [smart, free] }));
    const plans = await siteData.fetchVenuePlans();
    expect(plans.map((row) => row.plan)).toEqual(['FREE', 'BASIC', 'SMART', 'AI_SMART_PLUS']);
    expect(plans[2]).toEqual(smart);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).query).toContain('venuePlans');
  });

  it('shows the launch prices, with nothing on sale but Free, when the API is down', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const plans = await siteData.fetchVenuePlans();
    expect(plans.map((row) => [row.annual_price_paise, row.on_sale])).toEqual([
      [0, true],
      [499_900, false],
      [999_900, false],
      [1_999_900, false],
    ]);
  });
});

describe('fetchSolutions', () => {
  const entry = {
    title: 'Host Pass',
    slug: 'host-pass',
    summary: 'Tools for hosts',
    body: '',
    category: 'Hosting',
    category_slug: 'hosting',
    image_url: '',
    cta_label: '',
    cta_url: '',
    audience: 'HOST',
    coming_soon: false,
    sort_order: 1,
  };

  it('serves the Website portal\'s published solutions', async () => {
    fetchMock.mockResolvedValue(ok({ publicWebsiteContent: [entry] }));
    expect(await siteData.fetchSolutions()).toEqual([entry]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).query).toContain('publicWebsiteContent(type: SOLUTIONS)');
  });

  it('gives a Venue Smart offering the screen of its feature when the portal has no picture for it', async () => {
    const bare = { ...entry, title: 'Café POS & Billing', slug: 'cafe-pos-billing', audience: 'VENUE' };
    const own = { ...bare, slug: 'table-qr-ordering', image_url: 'https://cdn.example/qr.jpg' };
    fetchMock.mockResolvedValue(ok({ publicWebsiteContent: [bare, own, entry] }));
    const [pos, qr, other] = await siteData.fetchSolutions();
    expect(pos.image_url).toBe('/solutions/cafe-pos-billing.webp');
    expect(qr.image_url).toBe('https://cdn.example/qr.jpg');
    expect(other.image_url).toBe('');
  });

  it('respects an empty list from a reachable API (everything unpublished)', async () => {
    fetchMock.mockResolvedValue(ok({ publicWebsiteContent: [] }));
    expect(await siteData.fetchSolutions()).toEqual([]);
  });

  it('lists the Venue Kit when the API cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const fallback = await siteData.fetchSolutions();
    expect(fallback.map((s) => `/solutions/${s.category_slug}/${s.slug}`)).toEqual([
      '/solutions/cafe-restaurant-automation/venue-kit',
    ]);
  });
});

describe('fetchAppVideos', () => {
  const video = { id: 'v1', title: 'Venue Studio: table QR', video_url: 'https://cdn.test/v1.mp4', audio_versions: [] };

  it('asks for the first page of one app\'s Learning videos and serves their rows', async () => {
    fetchMock.mockResolvedValue(ok({ publicAppVideos: { rows: [video] } }));
    expect(await siteData.fetchAppVideos('venue')).toEqual([video]);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.query).toContain('publicAppVideos(app_id: $app_id');
    expect(body.variables).toEqual({ app_id: 'venue', page: 1, page_size: 6 });
  });

  it('is empty when the API cannot be reached, answers with errors, or has no list', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(await siteData.fetchAppVideos('venue')).toEqual([]);
    fetchMock.mockResolvedValueOnce(ok(null, [{ message: 'boom' }]));
    expect(await siteData.fetchAppVideos('host')).toEqual([]);
    fetchMock.mockResolvedValueOnce(ok({ publicAppVideos: null }));
    expect(await siteData.fetchAppVideos('club')).toEqual([]);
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

describe('fetchBlogPosts', () => {
  it('lists the published posts the sitemap needs', async () => {
    const posts = [{ slug: 'first-post', published_at: '2026-12-01T00:00:00.000Z' }];
    fetchMock.mockResolvedValue(ok({ publicWebsiteContent: posts }));
    await expect(siteData.fetchBlogPosts()).resolves.toEqual(posts);
  });

  it('is empty when the API sends no list', async () => {
    fetchMock.mockResolvedValue(ok({ publicWebsiteContent: null }));
    await expect(siteData.fetchBlogPosts()).resolves.toEqual([]);
  });

  it('is empty when the API cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(siteData.fetchBlogPosts()).resolves.toEqual([]);
  });
});
