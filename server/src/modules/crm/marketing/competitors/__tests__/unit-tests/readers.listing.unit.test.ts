jest.mock('node:dns/promises', () => ({ lookup: jest.fn(async () => [{ address: '93.184.216.34', family: 4 }]) }));
jest.mock('../../../igLeads/igLead.serper', () => ({ searchPlaces: jest.fn(), searchWeb: jest.fn(), serperReady: jest.fn() }));

import { forgetRobots } from '../../competitor.web';
import type { ReadableSource, ReadOptions, SourceKind } from '../../competitor.types';
import { searchPlaces, searchWeb, serperReady, type PlaceHit } from '../../../igLeads/igLead.serper';
import { followersIn, isOfAccount, perWeek, readAppStore, readByWebSearch, readGooglePlace, readPlayStore, readTelegram, telegramPosts } from '../../readers/listing.reader';

/** The app stores, the map, Telegram, and the networks only Google shows anything of. */

const fetchMock = jest.fn();
const realFetch = globalThis.fetch;
const places = searchPlaces as jest.Mock;
const web = searchWeb as jest.Mock;
const ready = serperReady as jest.Mock;
const NOW = new Date('2026-12-01T06:00:00Z');
const OPTIONS: ReadOptions = { posts: 2, pages: 3, messages: 100, now: NOW };

const source = (kind: SourceKind, url: string, handle = '', over: Partial<ReadableSource> = {}): ReadableSource => ({ id: 's1', kind, url, handle, social_account_id: '', subject: 'Blue Tokai', city: '', ...over });
const html = (body: string, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html' } });
/** robots.txt answers 404, everything else this. */
const answer = (make: () => Response) => fetchMock.mockImplementation(async (url: URL | string) => (String(url).endsWith('/robots.txt') ? html('', 404) : make()));
const asked = () => fetchMock.mock.calls.map(([url]) => String(url));

beforeAll(() => {
  globalThis.fetch = fetchMock as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = realFetch;
});
beforeEach(() => {
  forgetRobots();
  fetchMock.mockReset();
  ready.mockReset().mockResolvedValue(true);
  places.mockReset().mockResolvedValue([]);
  web.mockReset().mockResolvedValue([]);
});

describe('the App Store', () => {
  const APP = source('APP_STORE', 'https://apps.apple.com/app/id42', '42');

  it('is asked in India, for the rating and the newest release', async () => {
    answer(() =>
      Response.json({
        results: [
          { trackName: 'Misfits', description: 'd'.repeat(2000), artworkUrl100: 'https://a.in/i.png', averageUserRating: 4.61, userRatingCount: 320, version: '2.1', currentVersionReleaseDate: '2026-11-20T00:00:00Z', releaseNotes: 'Bug fixes', trackViewUrl: 'https://apps.apple.com/in/app/id42' },
        ],
      })
    );
    const read = await readAppStore(APP, OPTIONS);
    expect(asked()).toEqual(['https://itunes.apple.com/lookup?id=42&country=in']);
    expect(read).toMatchObject({ status: 'OK', read_by: 'OFFICIAL_API', profile: { name: 'Misfits', picture_url: 'https://a.in/i.png' }, metrics: { rating: 4.61, rating_count: 320 } });
    expect(read.profile.bio).toHaveLength(1500);
    expect(read.items).toEqual([expect.objectContaining({ external_id: 'version:2.1', kind: 'RESULT', title: 'Version 2.1', text: 'Bug fixes', url: 'https://apps.apple.com/in/app/id42', published_at: new Date('2026-11-20T00:00:00Z') })]);
  });

  it('may leave everything out', async () => {
    answer(() => Response.json({ results: [{}] }));
    const read = await readAppStore(APP, OPTIONS);
    expect(read.metrics).toMatchObject({ rating: null, rating_count: null });
    expect(read.items).toEqual([expect.objectContaining({ external_id: 'version:', title: 'Version', url: APP.url, published_at: null })]);
  });

  it('keeps a release whose date cannot be read, without one', async () => {
    answer(() => Response.json({ results: [{ version: '2.2', currentVersionReleaseDate: 'soon' }] }));
    expect((await readAppStore(APP, OPTIONS)).items[0]).toMatchObject({ external_id: 'version:2.2', published_at: null });
  });

  it('is UNREADABLE when it has no such app', async () => {
    answer(() => Response.json({ results: [] }));
    expect(await readAppStore(APP, OPTIONS)).toMatchObject({ status: 'UNREADABLE', message: 'The App Store has no app with this id in India.' });
  });

  it('fails with Apple’s own words', async () => {
    answer(() => Response.json({ error: 'down' }, { status: 503 }));
    await expect(readAppStore(APP, OPTIONS)).rejects.toThrow('App Store: down');
  });
});

describe('Google Play', () => {
  const APP = source('PLAY_STORE', 'https://play.google.com/store/apps/details?id=in.misfits', 'in.misfits');

  it('is read in English for India, for the rating it publishes', async () => {
    answer(() => html('<meta property="og:title" content="Misfits - Apps"><meta property="og:description" content="Play"><meta property="og:image" content="https://a.in/i.png"><script type="application/ld+json">{"aggregateRating":{"ratingValue":"4.3","ratingCount":"1500"}}</script>'));
    const read = await readPlayStore(APP, OPTIONS);
    expect(asked()).toContain(`${APP.url}&hl=en&gl=in`);
    expect(read).toMatchObject({ status: 'OK', profile: { name: 'Misfits - Apps', bio: 'Play', picture_url: 'https://a.in/i.png' }, metrics: { rating: 4.3, rating_count: 1500 } });
  });

  it('says when nobody rated it yet', async () => {
    answer(() => html('<p>An app</p>'));
    expect(await readPlayStore(APP, OPTIONS)).toMatchObject({ status: 'PARTIAL', message: 'The app has no public rating yet.', profile: { name: '', bio: '', picture_url: '' }, metrics: { rating: null } });
  });

  it('is FAILED when there is no such app or it is down, and UNREADABLE when robots.txt says no', async () => {
    answer(() => html('gone', 404));
    expect(await readPlayStore(APP, OPTIONS)).toMatchObject({ status: 'FAILED' });
    fetchMock.mockReset().mockRejectedValue(new TypeError('fetch failed'));
    expect(await readPlayStore(APP, OPTIONS)).toMatchObject({ status: 'FAILED' });
    forgetRobots();
    fetchMock.mockReset().mockImplementation(async () => html('User-agent: *\nDisallow: /store'));
    expect(await readPlayStore(APP, OPTIONS)).toMatchObject({ status: 'UNREADABLE' });
  });
});

describe('Google Maps', () => {
  const place = (over: Partial<PlaceHit>): PlaceHit => ({ title: 'Blue Tokai Coffee Roasters', address: 'Gomti Nagar', phone: '', website: 'https://bluetokai.com', category: 'Cafe', rating: 4.4, rating_count: 900, maps_url: '', ...over });
  const PLACE = source('GOOGLE_PLACE', 'https://maps.app.goo.gl/x', '', { city: 'Lucknow' });

  it('answers the listing whose name is the business’s', async () => {
    places.mockResolvedValue([place({ title: 'Third Wave Coffee', rating: 1 }), place({})]);
    const read = await readGooglePlace(PLACE, OPTIONS);
    expect(places).toHaveBeenCalledWith('Blue Tokai Lucknow');
    expect(read).toMatchObject({ status: 'OK', read_by: 'WEB_SEARCH', profile: { name: 'Blue Tokai Coffee Roasters', bio: 'Cafe · Gomti Nagar', website: 'https://bluetokai.com' }, metrics: { rating: 4.4, rating_count: 900 }, links: ['https://bluetokai.com'] });
  });

  it('takes a shorter listed name, whatever its case and punctuation', async () => {
    places.mockResolvedValue([place({ title: 'BLUE-TOKAI!', website: '', address: '', rating: null })]);
    const read = await readGooglePlace({ ...PLACE, subject: 'Blue Tokai Coffee', city: '' }, OPTIONS);
    expect(places).toHaveBeenCalledWith('Blue Tokai Coffee');
    expect(read).toMatchObject({ status: 'OK', profile: { bio: 'Cafe' }, links: [], metrics: { rating: null } });
  });

  it.each([
    ['a title with no letters in it', 'Blue Tokai', '★★★'],
    ['one word of a longer name', 'Blue Tokai Coffee', 'Coffee'],
    ['another business', 'Blue Tokai', 'Tokai Blue Motors'],
    ['a name inside a longer word', 'Play', 'Playo Arena'],
    ['a longer word around its name', 'Playo Arena', 'Play Area'],
    ['a business with no letters in its name', '!!!', 'Blue Tokai'],
  ])('is not %s', async (_what, subject, title) => {
    places.mockResolvedValue([place({ title })]);
    expect((await readGooglePlace({ ...PLACE, subject }, OPTIONS)).status).toBe('UNREADABLE');
  });

  it('is the one named so, past the others that come before it', async () => {
    places.mockResolvedValue([place({ title: '★★★' }), place({ title: 'Coffee' }), place({ title: 'Blue Tokai, Hazratganj', rating: 4.1 })]);
    expect(await readGooglePlace(PLACE, OPTIONS)).toMatchObject({ status: 'OK', profile: { name: 'Blue Tokai, Hazratganj' }, metrics: { rating: 4.1 } });
  });

  it('is UNREADABLE when no listing is the business’s', async () => {
    places.mockResolvedValue([place({ title: 'Third Wave Coffee' })]);
    expect(await readGooglePlace(PLACE, OPTIONS)).toMatchObject({ status: 'UNREADABLE', message: 'Google Maps shows no place called "Blue Tokai" in Lucknow.' });
    expect(await readGooglePlace({ ...PLACE, city: '' }, OPTIONS)).toMatchObject({ message: 'Google Maps shows no place called "Blue Tokai".' });
  });

  it('asks for the search key when there is none', async () => {
    ready.mockResolvedValue(false);
    expect(await readGooglePlace(PLACE, OPTIONS)).toMatchObject({ status: 'FAILED', message: expect.stringContaining('Serper') });
    expect(places).not.toHaveBeenCalled();
  });
});

describe('a network only Google shows', () => {
  const hit = (link: string, title = 'Misfits', snippet = '') => ({ link, title, snippet });
  const COMPANY = source('LINKEDIN', 'https://www.linkedin.com/company/misfits/', 'company/misfits');

  it('keeps what Google shows of the account, and says that is all', async () => {
    web.mockResolvedValue([
      hit('https://www.linkedin.com/company/other', 'Other', '900K followers'),
      hit('https://in.linkedin.com/company/MISFITS', 'Misfits | LinkedIn', 'Misfits. 12.4K followers on LinkedIn.'),
      hit('https://www.linkedin.com/company/misfits/jobs', 'Jobs', '3 jobs'),
      hit('https://www.linkedin.com/company/misfits/posts', 'Posts', 'A post'),
    ]);
    const read = await readByWebSearch(COMPANY, OPTIONS);
    expect(web).toHaveBeenCalledWith('site:linkedin.com company misfits');
    expect(read).toMatchObject({ status: 'PARTIAL', read_by: 'WEB_SEARCH', profile: { name: 'Misfits | LinkedIn', bio: 'Misfits. 12.4K followers on LinkedIn.' }, metrics: { followers: 12_400 } });
    expect(read.items.map(({ external_id, kind, media_type }) => [external_id, kind, media_type])).toEqual([
      ['https://in.linkedin.com/company/MISFITS', 'RESULT', 'RESULT'],
      ['https://www.linkedin.com/company/misfits/jobs', 'RESULT', 'RESULT'],
    ]);
  });

  it('looks for the address when it names no account', async () => {
    web.mockResolvedValue([hit('https://facebook.com/marketplace/lucknow')]);
    const read = await readByWebSearch(source('FACEBOOK', 'https://facebook.com/marketplace/lucknow'), OPTIONS);
    expect(web).toHaveBeenCalledWith('site:facebook.com Blue Tokai');
    expect(read).toMatchObject({ status: 'PARTIAL', metrics: { followers: null } });
  });

  it('is UNREADABLE when Google shows nothing of it, and FAILED without the search key', async () => {
    web.mockResolvedValue([hit('https://www.linkedin.com/company/other')]);
    expect(await readByWebSearch(COMPANY, OPTIONS)).toMatchObject({ status: 'UNREADABLE', message: 'Google shows nothing public from this account.' });
    ready.mockResolvedValue(false);
    expect(await readByWebSearch(COMPANY, OPTIONS)).toMatchObject({ status: 'FAILED', message: expect.stringContaining('Serper') });
  });

  it.each([
    ['1,204 Followers', 1204],
    ['3.1 million subscribers on YouTube', 3_100_000],
    ['10M+ monthly viewers', 10_000_000],
    ['Join 2 lakh followers', 200_000],
    ['2 lakhs followers', 200_000],
    ['1.5 crore+ subscribers', 15_000_000],
    ['2 billion followers', 2_000_000_000],
    ['10M  followers', 10_000_000],
    ['5 new followers', null],
    ['12 Twitter followers', null],
    ['Photos, followers and more', null],
    ['3 new followers today. 12.4K followers', 12_400],
    ['Photos, followers. 12.4K followers', 12_400],
    ['2 lakh followers · 9 new followers', 200_000],
    ['following 12', null],
    ['12 friends', null],
    ['', null],
  ])('reads "%s" as %s followers', (text, count) => {
    expect(followersIn(text)).toBe(count);
  });
});

describe('whether a result is the account’s', () => {
  it.each([
    ['https://x.com/meetup', 'meetup'],
    ['https://x.com/MEETUP?s=20', 'meetup'],
    ['https://x.com/meetup/status/1', 'meetup'],
    ['https://www.threads.net/@meetup/post/1', 'meetup'],
    ['https://www.youtube.com/@Misfits/videos', '@misfits'],
    ['https://in.linkedin.com/company/misfits/jobs', 'company/misfits'],
    ['https://www.facebook.com/profile.php?id=100042', '100042'],
    ['https://www.facebook.com/%E0%A4%96%E0%A5%87%E0%A4%B2/', 'खेल'],
  ])('%s is %s', (link, account) => {
    expect(isOfAccount(link, account)).toBe(true);
  });

  it.each([
    ['https://x.com/meetupindia', 'meetup'],
    ['https://x.com/themeetup', 'meetup'],
    ['https://www.linkedin.com/company/misfits-india', 'company/misfits'],
    ['https://www.linkedin.com/in/misfits', 'company/misfits'],
    ['https://x.com/search?q=meetup', 'meetup'],
    ['https://x.com/hashtag/meetup', 'meetup'],
    ['https://www.facebook.com/groups/meetup/', 'meetup'],
    ['https://www.pinterest.com/other/meetup/', 'meetup'],
    ['https://www.youtube.com/hashtag/misfits', '@misfits'],
    ['https://www.facebook.com/profile.php?id=1000421', '100042'],
    ['https://x.com/%E0%A4%A', 'meetup'],
    ['not an address', 'meetup'],
  ])('%s is not %s', (link, account) => {
    expect(isOfAccount(link, account)).toBe(false);
  });

  it('knows an account that lives under a section, and one further down its own address', () => {
    const group = 'https://www.facebook.com/groups/runners';
    expect(isOfAccount('https://www.facebook.com/groups/runners/posts/1', 'runners', group)).toBe(true);
    expect(isOfAccount('https://www.facebook.com/runners', 'runners', group)).toBe(false);
    expect(isOfAccount('https://www.facebook.com/misfits/videos', 'misfits', 'https://www.facebook.com/misfits/about/')).toBe(true);
    expect(isOfAccount('https://www.facebook.com/profile.php?id=1', '2', 'https://www.facebook.com/profile.php?id=2')).toBe(false);
  });

  it('so another account’s followers are never taken for its own', async () => {
    web.mockResolvedValue([{ link: 'https://x.com/meetupindia', title: 'Meetup India', snippet: '90K followers' }]);
    expect(await readByWebSearch(source('X', 'https://x.com/meetup', 'meetup'), OPTIONS)).toMatchObject({ status: 'UNREADABLE', metrics: { followers: null }, items: [] });
  });
});

describe('a Telegram channel', () => {
  const CHANNEL = source('TELEGRAM', 'https://t.me/misfits', 'misfits');
  const message = (id: string, text: string, at: string, views = '') =>
    `<div data-post="${id}"><div class="tgme_widget_message_text js">${text}</div>${views && `<span class="tgme_widget_message_views">${views}</span>`}<time datetime="${at}"></time></div>`;
  const preview = (body: string) => `<meta property="og:title" content="Misfits"><meta property="og:description" content="Games"><div><span class="counter_value">1.2K</span> <span class="counter_type">subscribers</span></div>${body}`;

  it('is read from the preview Telegram publishes', async () => {
    answer(() => html(preview(message('misfits/1', 'old', '2026-06-01T00:00:00Z') + message('misfits/2', 'Game <b>night</b><br>#games', '2026-11-20T00:00:00Z', '2.4K') + message('misfits/3', 'Another', '2026-11-28T00:00:00Z'))));
    const read = await readTelegram(CHANNEL, OPTIONS);
    expect(asked()).toContain('https://t.me/s/misfits');
    expect(read).toMatchObject({ status: 'OK', profile: { name: 'Misfits', bio: 'Games' }, metrics: { members: 1200, messages_per_week: 0.5 } });
    expect(read.items.map(({ external_id, text, views, url, hashtags }) => [external_id, text, views, url, hashtags])).toEqual([
      ['misfits/2', 'Game night #games', 2400, 'https://t.me/misfits/2', ['games']],
      ['misfits/3', 'Another', null, 'https://t.me/misfits/3', []],
    ]);
  });

  it('is UNREADABLE when it has no preview, and FAILED when Telegram is down', async () => {
    answer(() => html('<p>This channel is private</p>'));
    expect(await readTelegram(CHANNEL, OPTIONS)).toMatchObject({ status: 'UNREADABLE' });
    answer(() => html('no', 500));
    expect(await readTelegram(CHANNEL, OPTIONS)).toMatchObject({ status: 'FAILED', message: 'Telegram could not be reached.' });
  });

  it('is named by its handle when the page names it nothing, with unknown members', async () => {
    answer(() => html(message('misfits/2', 'Hi', '2026-11-20T00:00:00Z')));
    expect(await readTelegram(CHANNEL, OPTIONS)).toMatchObject({ profile: { name: 'misfits', bio: '' }, metrics: { members: null } });
  });

  it('reads the characters a message was written with, and a date that is not one as none', () => {
    const [post] = telegramPosts(message('m/1', 'Tom &amp; Jerry&#39;s <b>night</b> &lt;3', 'garbage'));
    expect(post).toMatchObject({ text: "Tom & Jerry's night <3", published_at: null });
    expect(perWeek([post?.published_at ?? null], NOW)).toBeNull();
  });

  it('keeps a message with no words, no date or cut short, and none without an id', () => {
    const posts = telegramPosts('<div data-post="m/1"><img></div><div data-post="m/2"><div class="tgme_widget_message_text" <div data-post="m/3"><div class="tgme_widget_message_text">cut<div data-post=""><p>x');
    expect(posts.map(({ external_id, text, published_at }) => [external_id, text, published_at])).toEqual([
      ['m/1', '', null],
      ['m/2', '', null],
      ['m/3', '', null],
    ]);
    expect(telegramPosts('<p>none</p>')).toEqual([]);
  });
});

describe('how much is written a week', () => {
  const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

  it('is the last four weeks, and unknown when nothing carries a date', () => {
    expect(perWeek([daysAgo(1), daysAgo(28), daysAgo(29), null], NOW)).toBe(0.5);
    expect(perWeek([daysAgo(90)], NOW)).toBe(0);
    expect(perWeek([null], NOW)).toBeNull();
    expect(perWeek([], NOW)).toBeNull();
  });
});
