import { describe, expect, it } from 'vitest';
import { appPage, builtApp, twoVideos } from './__tests__/apps-fixtures';
import { appDescription, appImage, appJsonLd, appJsonLdScript, appMetaTags, isoDuration, type AppSeoInput } from './apps-seo';

const input = (over: Partial<AppSeoInput> = {}): AppSeoInput => ({
  app: builtApp(),
  page: appPage(),
  videos: twoVideos(),
  url: 'https://duncit.com/apps/venue-studio',
  siteUrl: 'https://duncit.com',
  siteName: 'Duncit',
  crumbs: { home: 'Home', apps: 'Apps' },
  ...over,
});

type Graph = { '@graph': Record<string, unknown>[] };

describe('isoDuration', () => {
  it('writes seconds as an ISO-8601 duration', () => {
    expect(isoDuration(65)).toBe('PT1M5S');
    expect(isoDuration(3725)).toBe('PT1H2M5S');
    expect(isoDuration(3600)).toBe('PT1H');
    expect(isoDuration(0)).toBe('PT0S');
    expect(isoDuration(Number.NaN)).toBe('PT0S');
    expect(isoDuration(-5)).toBe('PT0S');
  });
});

describe('appDescription / appImage', () => {
  it('prefers the tagline, then the about text, then the built description', () => {
    expect(appDescription(input())).toBe('Your venue, booked.');
    expect(appDescription(input({ page: appPage({ tagline: '' }) }))).toBe('Run slots & payouts.');
    expect(appDescription(input({ page: appPage({ tagline: '', about: '' }) }))).toBe('Run your venue on Duncit.');
    expect(appDescription(input({ page: null }))).toBe('Run your venue on Duncit.');
  });

  it('shares the promo poster, else the feature graphic on the site, else an absolute one as it is', () => {
    expect(appImage(input())).toBe('https://cdn.test/promo.jpg');
    expect(appImage(input({ page: null }))).toBe('https://duncit.com/apps/venue/feature.webp');
    expect(appImage(input({ page: null, app: builtApp({ feature: 'https://cdn.test/f.webp' }) }))).toBe('https://cdn.test/f.webp');
  });
});

describe('appMetaTags', () => {
  it('names the page, describes it, points at its canonical address and shows the wide card', () => {
    const tags = appMetaTags(input());
    expect(tags).toContain('<title>Venue Studio app | Duncit</title>');
    expect(tags).toContain('<meta name="description" content="Your venue, booked." />');
    expect(tags).toContain('<link rel="canonical" href="https://duncit.com/apps/venue-studio" />');
    expect(tags).toContain('summary_large_image');
    expect(tags).not.toContain('noindex');
  });
});

describe('appJsonLd', () => {
  it('describes the app, its breadcrumb trail, its promo video and every learning video', () => {
    const graph = (appJsonLd(input()) as Graph)['@graph'];
    const [software, crumbs, promo, first, second] = graph;
    expect(software).toMatchObject({
      '@type': 'SoftwareApplication',
      name: 'Venue Studio',
      operatingSystem: 'Android, iOS',
      applicationCategory: 'BusinessApplication',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
      downloadUrl: ['https://play.google.com/store/apps/details?id=venue'],
      installUrl: 'https://play.google.com/store/apps/details?id=venue',
      screenshot: ['https://cdn.test/s1.webp'],
      image: 'https://duncit.com/apps/venue/icon.webp',
    });
    expect(crumbs).toMatchObject({ '@type': 'BreadcrumbList' });
    expect((crumbs.itemListElement as { name: string; item: string }[]).map((item) => [item.name, item.item])).toEqual([
      ['Home', 'https://duncit.com/'],
      ['Apps', 'https://duncit.com/apps'],
      ['Venue Studio', 'https://duncit.com/apps/venue-studio'],
    ]);
    expect(promo).toMatchObject({ '@type': 'VideoObject', name: 'Venue Studio', duration: 'PT1M15S', contentUrl: 'https://cdn.test/promo.mp4', uploadDate: '2026-12-01T10:00:00.000Z' });
    expect(first).toMatchObject({ name: 'Accept a slot', duration: 'PT1M5S', embedUrl: 'https://duncit.com/apps/venue-studio?v=v1', thumbnailUrl: 'https://cdn.test/v1.jpg' });
    expect(second).toMatchObject({ duration: 'PT1H2M5S' });
    expect(second.thumbnailUrl).toBeUndefined();
  });

  it('for the member app with no store page, no promo and no portal page: no install link, the feature graphic as screenshot', () => {
    const app = builtApp({ member: true, links: [{ platform: 'android', url: null }, { platform: 'web', url: 'https://mweb.duncit.com' }] });
    const graph = (appJsonLd(input({ app, page: null, videos: [twoVideos()[0], { ...twoVideos()[0], id: 'v3', description: '', created_at: '' }] })) as Graph)['@graph'];
    expect(graph[0]).toMatchObject({ applicationCategory: 'SocialNetworkingApplication', operatingSystem: 'Android', downloadUrl: [], screenshot: ['https://duncit.com/apps/venue/feature.webp'] });
    expect(graph[0].installUrl).toBeUndefined();
    expect(graph.filter((node) => node['@type'] === 'VideoObject')).toHaveLength(2);
    expect(graph[3]).toMatchObject({ description: 'Accept a slot' });
    expect(graph[3].uploadDate).toBeUndefined();
  });

  it('uses the feature graphic as screenshot when the portal page has none', () => {
    const graph = (appJsonLd(input({ page: appPage({ screenshots: [], promo_video_url: '' }) })) as Graph)['@graph'];
    expect(graph[0].screenshot).toEqual(['https://duncit.com/apps/venue/feature.webp']);
    expect(graph.filter((node) => node['@type'] === 'VideoObject')).toHaveLength(2);
  });

  it('writes a script no author text can close', () => {
    const script = appJsonLdScript(input({ app: builtApp({ name: '</script><script>alert(1)' }) }));
    expect(script.startsWith('<script type="application/ld+json">')).toBe(true);
    expect(script.match(/<\/script>/g)).toHaveLength(1);
    expect(script).toContain(String.raw`\u003c/script>`);
  });
});
