import { describe, expect, it, vi } from 'vitest';
import { WEBSITE_STUDIO_APPS_QUERY } from '@duncit/brand/studio-apps';
import { APP_PAGE, APP_VIDEOS } from '../scripts/apps/queries';
import { appPage, builtApp, builtPage, twoVideos } from './__tests__/apps-fixtures';
import { APPS_MANIFEST } from './apps-page';
import { DATA_ID, slotStart } from './apps-render';
import { appsAnswer, embeddedJson, scriptJson, type AppsContext } from './apps-route';

const MANIFEST = JSON.stringify([
  { id: 'duncit', slug: 'duncit' },
  { id: 'venue', slug: 'venue-studio' },
  { id: 'host', slug: 'host-studio' },
]);

interface Answers {
  studios?: unknown;
  page?: unknown;
  videos?: unknown;
}

function context(answers: Answers = {}, pages: Record<string, string | null> = {}): AppsContext & { ask: ReturnType<typeof vi.fn> } {
  const files: Record<string, string | null> = { [APPS_MANIFEST]: MANIFEST, '/apps/venue-studio': builtPage(), '/apps/duncit': builtPage(builtApp({ id: 'duncit', name: 'Duncit' })), ...pages };
  const ask = vi.fn(async (query: string) => {
    if (query === WEBSITE_STUDIO_APPS_QUERY) return answers.studios ?? null;
    if (query === APP_PAGE) return answers.page ?? null;
    if (query === APP_VIDEOS) return answers.videos ?? null;
    return null;
  });
  return {
    siteUrl: 'https://duncit.com',
    readPage: (path) => files[path] ?? null,
    ask: ask as unknown as AppsContext['ask'] & ReturnType<typeof vi.fn>,
    branding: async () => ({ name: 'Duncit', logoUrl: null }),
  };
}

const live = { studioApps: [{ studio: 'venue', name: 'Venue Studio', play_store_url: null, app_store_url: null }, { studio: 'host', name: 'Host Hub', play_store_url: null, app_store_url: null }] };
const html = (answer: Awaited<ReturnType<typeof appsAnswer>>) => (answer as { html: string }).html;

describe('embeddedJson / scriptJson', () => {
  it('reads a script element\'s JSON, and null when it is missing or broken', () => {
    expect(embeddedJson('<script type="application/json" id="x">{"a":1}</script>', 'x')).toEqual({ a: 1 });
    expect(embeddedJson('<p></p>', 'x')).toBeNull();
    expect(embeddedJson('<script id="x">{nope</script>', 'x')).toBeNull();
  });

  it('writes JSON no text can break out of', () => {
    expect(scriptJson({ a: '</script>' })).toBe(String.raw`{"a":"\u003c/script>"}`);
  });
});

describe('appsAnswer', () => {
  it('leaves every other address alone, and every address when the build has no manifest', async () => {
    expect(await appsAnswer('/apps', '', context())).toBe('NONE');
    expect(await appsAnswer('/apps/duncit/icon.webp', '', context())).toBe('NONE');
    expect(await appsAnswer('/apps/duncit', '', context({}, { [APPS_MANIFEST]: null }))).toBe('NONE');
    expect(await appsAnswer('/apps/duncit', '', context({}, { [APPS_MANIFEST]: '{broken' }))).toBe('NONE');
  });

  it('is a 404 for a slug no app has, or an app whose built page is missing or unreadable', async () => {
    expect(await appsAnswer('/apps/nope', '', context())).toBe('MISSING');
    expect(await appsAnswer('/apps/host-studio', '', context())).toBe('MISSING');
    expect(await appsAnswer('/apps/venue-studio', '', context({}, { '/apps/venue-studio': '<html></html>' }))).toBe('MISSING');
  });

  it('moves an old /apps/<id> address, and a renamed app\'s old slug, to the live slug for good (keeping ?v=)', async () => {
    expect(await appsAnswer('/apps/venue', '?v=v2', context())).toEqual({ redirect: '/apps/venue-studio?v=v2' });
    expect(await appsAnswer('/apps/host-studio', '', context({ studios: live }))).toEqual({ redirect: '/apps/host-hub' });
    expect(await appsAnswer('/apps/host', '', context({ studios: live }))).toEqual({ redirect: '/apps/host-hub' });
  });

  it('serves a renamed app at its live slug from the page it was built under, canonical at the live slug', async () => {
    const answer = await appsAnswer('/apps/host-hub', '', context({ studios: live }, { '/apps/host-studio': builtPage(builtApp({ id: 'host' })) }));
    expect(html(answer)).toContain('<link rel="canonical" href="https://duncit.com/apps/host-hub" />');
  });

  it('keeps two live names that slug alike apart', async () => {
    const twins = { studioApps: [{ studio: 'venue', name: 'Studio', play_store_url: null, app_store_url: null }, { studio: 'host', name: 'Studio', play_store_url: null, app_store_url: null }] };
    expect(await appsAnswer('/apps/host', '', context({ studios: twins }))).toEqual({ redirect: '/apps/studio-host' });
  });

  it('fills the built page with the live page and videos, its card, its structured data and the data it drew with', async () => {
    const answer = await appsAnswer('/apps/venue-studio', '?v=v2', context({ page: { publicAppPage: appPage() }, videos: { publicAppVideos: { rows: twoVideos() } } }));
    const page = html(answer);
    expect(page).toContain(`${slotStart('tagline')}Your venue, booked.`);
    expect(page).toContain('Track &lt;payouts&gt;');
    expect(page).not.toContain('Built feature');
    expect(page).toContain('src="https://cdn.test/promo.mp4"');
    expect(page).toMatch(/data-learning-title[^>]*>See payouts</);
    expect(page).not.toContain('Drawn phone');
    expect(page).toContain('Run slots &amp; payouts.');
    expect(page).toContain('https://cdn.test/s1.webp');
    expect(page).toMatch(/Learning videos<\/dt><dd[^>]*>2</);
    expect(page).not.toContain('skeleton');
    expect(page).toContain('<title>Venue Studio app | Duncit</title>');
    expect(page).toContain('<link rel="canonical" href="https://duncit.com/apps/venue-studio" />');
    expect(page).toContain('"@type":"SoftwareApplication"');
    expect(page.indexOf('application/ld+json')).toBeLessThan(page.indexOf('</head>'));
    expect(embeddedJson<{ videos: unknown[] }>(page, DATA_ID)?.videos).toHaveLength(2);
  });

  it('with the API down, sends the built page with its card and the build\'s copy, and embeds no data', async () => {
    const page = html(await appsAnswer('/apps/venue-studio/', '', context()));
    expect(page).toContain('Built tagline');
    expect(page).toContain('Built feature');
    expect(page).toContain('Drawn phone');
    expect(page).toContain('skeleton');
    expect(page).toContain('<meta name="description" content="Run your venue on Duncit." />');
    expect(embeddedJson(page, DATA_ID)).toBeNull();
  });

  it('keeps the built words where the portal left a field empty', async () => {
    const page = html(await appsAnswer('/apps/venue-studio', '', context({ page: { publicAppPage: appPage({ tagline: '', highlights: [] }) }, videos: { publicAppVideos: { rows: [] } } })));
    expect(page).toContain('Built tagline');
    expect(page).toContain('Built feature');
    expect(page).toContain('Learning videos for this app are on their way.');
  });

  it('sends a page whose build carries no copy as it is', async () => {
    const bare = builtPage().replace(/<script type="application\/json" id="apps-copy">[\s\S]*?<\/script>/, '');
    expect(html(await appsAnswer('/apps/venue-studio', '', context({}, { '/apps/venue-studio': bare })))).toBe(bare);
  });
});
