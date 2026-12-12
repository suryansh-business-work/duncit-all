import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * site-config is mostly a content manifest, but the top of it is not: three
 * URLs each fall back to a local target or a production one depending on the
 * environment, and `siteContent()` memoises a single translator fetch for the
 * whole build. Those are the parts a wrong answer would break (a dev server
 * silently pointing at the production API is the failure the file's own
 * comment warns about), so they are what this covers.
 */

const getSiteTranslator = vi.fn();

vi.mock('@duncit/brand/site-i18n', () => ({
  getSiteTranslator: (url: string) => getSiteTranslator(url),
}));

/** The translator returns the key, so a missing key is visible rather than blank. */
const echoTranslator = { t: (key: string) => key };

beforeEach(() => {
  vi.resetModules();
  getSiteTranslator.mockReset();
  getSiteTranslator.mockResolvedValue(echoTranslator);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('the environment the site talks to', () => {
  it('points at local services when Astro is running a dev server', async () => {
    vi.stubEnv('DEV', true);
    const { siteUrls } = await import('./site-config');

    expect(siteUrls.isDevelopment).toBe(true);
    expect(siteUrls.mwebUrl).toBe('http://localhost:2003');
    expect(siteUrls.graphqlUrl).toBe('http://localhost:2001/graphql');
    expect(siteUrls.mainSiteUrl).toBe('http://localhost:2000');
  });

  it('points at production services for a normal build', async () => {
    vi.stubEnv('DEV', false);
    const { siteUrls } = await import('./site-config');

    expect(siteUrls.isDevelopment).toBe(false);
    expect(siteUrls.mwebUrl).toBe('https://mweb.duncit.com');
    expect(siteUrls.graphqlUrl).toBe('https://server.duncit.com/graphql');
    expect(siteUrls.mainSiteUrl).toBe('https://duncit.com');
  });

  it('forces the dev targets for a built preview via PUBLIC_IS_DEVELOPMENT', async () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('PUBLIC_IS_DEVELOPMENT', 'true');
    const { siteUrls } = await import('./site-config');

    expect(siteUrls.isDevelopment).toBe(true);
    expect(siteUrls.mwebUrl).toBe('http://localhost:2003');
  });

  it('lets an explicit PUBLIC_GRAPHQL_URL win, and falls back to the staging twins for it', async () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('PUBLIC_GRAPHQL_URL', 'https://staging.server.duncit.com/graphql');
    const { siteUrls } = await import('./site-config');

    expect(siteUrls.graphqlUrl).toBe('https://staging.server.duncit.com/graphql');
    expect(siteUrls.mwebUrl).toBe('https://staging.mweb.duncit.com');
    expect(siteUrls.mainSiteUrl).toBe('https://staging.duncit.com');
    expect(siteUrls.siteUrl).toBe('https://staging.earnwith.duncit.com');
  });

  it('links to the product domains the build fetched from the Tech portal', async () => {
    vi.stubEnv('DEV', false);
    vi.stubGlobal('__DUNCIT_PRODUCT_DOMAINS__', {
      mweb_url: 'https://app.example.com/',
      main_site_url: 'https://example.com',
      earnwith_url: 'https://earn.example.com',
    });
    const { siteUrls } = await import('./site-config');

    expect(siteUrls.mwebUrl).toBe('https://app.example.com');
    expect(siteUrls.mainSiteUrl).toBe('https://example.com');
    expect(siteUrls.siteUrl).toBe('https://earn.example.com');
  });
});

describe('siteContent', () => {
  it('builds the site from the catalogue, and asks the API it was pointed at', async () => {
    vi.stubEnv('DEV', false);
    const { siteContent, siteUrls } = await import('./site-config');
    const content = await siteContent();

    expect(getSiteTranslator).toHaveBeenCalledWith(siteUrls.graphqlUrl);
    expect(content.brand.name).toBe('website.earn.brand.name');
    expect(content.nav.links).toHaveLength(6);
    // Five ways to earn, each opening its own role page on this site.
    expect(content.paths.map((path) => path.href)).toEqual(['/venue', '/host', '/club-admin', '/ecomm', '/freelancer']);
    expect(content.calculator.roles.map((r) => r.key)).toEqual(['host', 'club_admin']);
  });

  it('carries the resolved URLs into the links it builds', async () => {
    vi.stubEnv('DEV', false);
    const { siteContent } = await import('./site-config');
    const content = await siteContent();

    expect(content.nav.login.href).toBe('https://mweb.duncit.com/login');
    expect(content.nav.links[0].href).toBe('https://duncit.com/about');
    expect(content.nav.links.at(-1)).toEqual({ label: 'website.nav.apps', href: 'https://duncit.com/apps' });
    expect(content.platform.button.href).toBe('https://mweb.duncit.com/earn');
  });

  it('requests the catalogue ONCE however many components ask for it', async () => {
    const { siteContent } = await import('./site-config');

    const [first, second] = await Promise.all([siteContent(), siteContent()]);
    const third = await siteContent();

    // A static build renders every page in one process, and each component
    // awaits this same promise in its frontmatter. Re-fetching per component
    // would multiply one request by the whole page count.
    expect(getSiteTranslator).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
    expect(third).toBe(first);
  });

  it('serves the Pexels resizer rather than multi-megabyte originals', async () => {
    const { siteContent } = await import('./site-config');
    const content = await siteContent();

    // The hero is full-bleed so it asks for a desktop width; the cards do not.
    expect(content.hero.image).toContain('w=1920');
    expect(content.paths[0].image).toContain('w=800');
    expect(content.hero.image).toContain('auto=compress');
  });

  it('renders no screenshot strip until real product shots exist', async () => {
    const { siteContent } = await import('./site-config');
    const content = await siteContent();

    expect(content.screenshots.items).toEqual([]);
  });
});
