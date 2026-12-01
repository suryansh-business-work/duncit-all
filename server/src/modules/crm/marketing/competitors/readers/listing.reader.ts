import { decodeHtmlEntities } from '@utils/html';
import { parseOpenGraph } from '@utils/open-graph';
import { socialJson, withQuery } from '../../social/providers/http';
import { searchPlaces, searchWeb, serperReady, type WebHit } from '../../igLeads/igLead.serper';
import { noRead, readOf, type SourceReader } from '../competitor.types';
import { countIn, isScale, jsonLd, ratingOf, readPolitely } from '../competitor.web';
import { dateOf, postItem } from './reader.posts';

/**
 * Where a business is listed rather than where it posts: the app stores and
 * Google Maps, read for the rating people give it; and the networks that let
 * nobody read another account, where only what Google already shows is kept.
 */
const NO_SEARCH = 'Add the Serper key under Marketing › Settings › Integrations to read this.';

interface StoreApp {
  trackName?: string;
  description?: string;
  artworkUrl100?: string;
  averageUserRating?: number;
  userRatingCount?: number;
  version?: string;
  currentVersionReleaseDate?: string;
  releaseNotes?: string;
  trackViewUrl?: string;
}

/** Apple's own public lookup of an app. */
export const readAppStore: SourceReader = async (source) => {
  const found = await socialJson<{ results?: StoreApp[] }>('App Store', withQuery('https://itunes.apple.com/lookup', { id: source.handle, country: 'in' }));
  const app = found.results?.[0];
  if (!app) return noRead('UNREADABLE', 'OFFICIAL_API', 'The App Store has no app with this id in India.');
  const release = postItem({
    external_id: `version:${app.version ?? ''}`,
    kind: 'RESULT',
    title: `Version ${app.version ?? ''}`.trim(),
    text: app.releaseNotes ?? '',
    url: app.trackViewUrl ?? source.url,
    published_at: dateOf(app.currentVersionReleaseDate),
  });
  return readOf('OFFICIAL_API', {
    profile: { name: app.trackName ?? '', bio: (app.description ?? '').slice(0, 1500), picture_url: app.artworkUrl100 ?? '' },
    metrics: { rating: app.averageUserRating ?? null, rating_count: app.userRatingCount ?? null },
    items: [release],
  });
};

/** Google Play has no lookup; its public page publishes the rating as structured data. */
export const readPlayStore: SourceReader = async (source) => {
  const { page, refused } = await readPolitely(`${source.url}&hl=en&gl=in`);
  if (refused) return noRead('UNREADABLE', 'PUBLIC_PAGE', 'Google Play does not let this page be read.');
  if (!page || page.status >= 400) return noRead('FAILED', 'PUBLIC_PAGE', 'Google Play has no app under this id, or could not be reached.');
  const og = parseOpenGraph(page.body, page.url);
  const { rating, rating_count } = ratingOf(jsonLd(page.body));
  return readOf('PUBLIC_PAGE', {
    message: rating === null ? 'The app has no public rating yet.' : '',
    profile: { name: og.title ?? '', bio: og.description ?? '', picture_url: og.image ?? '' },
    metrics: { rating, rating_count },
  });
};

const words = (value: string): string => value.toLowerCase().replaceAll(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/** Whether a listing's title is the business's name: the whole of it, or (two words or more) a part of it. */
function sameName(name: string, title: string): boolean {
  if (!name || !title) return false;
  const says = (text: string, part: string) => ` ${text} `.includes(` ${part} `);
  return says(title, name) || (title.includes(' ') && says(name, title));
}

/** The listing Google Maps gives for the business, only when its name is the business's. */
export const readGooglePlace: SourceReader = async (source) => {
  if (!(await serperReady())) return noRead('FAILED', 'WEB_SEARCH', NO_SEARCH);
  const places = await searchPlaces([source.subject, source.city].filter(Boolean).join(' '));
  const place = places.find(({ title }) => sameName(words(source.subject), words(title)));
  const where = source.city ? ` in ${source.city}` : '';
  if (!place) return noRead('UNREADABLE', 'WEB_SEARCH', `Google Maps shows no place called "${source.subject}"${where}.`);
  return readOf('WEB_SEARCH', {
    profile: { name: place.title, bio: [place.category, place.address].filter(Boolean).join(' · '), website: place.website },
    metrics: { rating: place.rating, rating_count: place.rating_count },
    links: place.website ? [place.website] : [],
  });
};

/** "12.4K followers", in the words Google shows beside an account. */
export function followersIn(text: string): number | null {
  for (const [, count = '', word = ''] of text.matchAll(/(\d[\d.,]{0,14})\s?([a-z]{0,8})\+?\s{1,3}(?:followers|subscribers|monthly viewers)/gi)) {
    // "5 new followers" is news about them, not how many there are.
    if (!word || isScale(word)) return countIn(`${count}${word}`);
  }
  return null;
}

const pathOf = (path: string): string => `/${path.toLowerCase().split('/').filter(Boolean).map((part) => part.replace(/^@/, '')).join('/')}/`;

/** Where on its network the account lives, with what comes before it: /misfits/, /groups/runners/, /company/x/. */
function homeOf(handle: string, address: string): string {
  const name = pathOf(handle);
  const own = address ? pathOf(decodeURI(new URL(address).pathname)) : name;
  const at = own.indexOf(name);
  return at === -1 ? name : own.slice(0, at + name.length);
}

/** Whether a result is the account's own page or something on it, by whole path parts: @meetup is neither @meetupindia nor #meetup. */
export function isOfAccount(link: string, handle: string, address = ''): boolean {
  try {
    const url = new URL(link);
    return pathOf(decodeURI(url.pathname)).startsWith(homeOf(handle, address)) || url.searchParams.get('id') === handle;
  } catch {
    return false;
  }
}

const resultItem = (hit: WebHit) => postItem({ external_id: hit.link, kind: 'RESULT', title: hit.title, text: hit.snippet, url: hit.link, media_type: 'RESULT', hashtags: [] });

/** Facebook, Threads, X, LinkedIn and Pinterest: no official way to read another account, so what Google shows of it. */
export const readByWebSearch: SourceReader = async (source, options) => {
  if (!(await serperReady())) return noRead('FAILED', 'WEB_SEARCH', NO_SEARCH);
  const { hostname, pathname } = new URL(source.url);
  const account = source.handle || decodeURI(pathname);
  const hits = await searchWeb(`site:${hostname.replace(/^www\./, '')} ${source.handle.replaceAll('/', ' ') || source.subject}`);
  const mine = hits.filter(({ link }) => isOfAccount(link, account, source.url));
  if (mine.length === 0) return noRead('UNREADABLE', 'WEB_SEARCH', 'Google shows nothing public from this account.');
  const text = mine.map((hit) => `${hit.title} ${hit.snippet}`).join(' ');
  return readOf('WEB_SEARCH', {
    message: 'This network lets nobody read another account, so only what Google shows of it is kept.',
    profile: { name: mine[0]?.title ?? '', bio: mine[0]?.snippet ?? '' },
    metrics: { followers: followersIn(text) },
    items: mine.slice(0, options.posts).map(resultItem),
  });
};

const TELEGRAM_POST = 'data-post="';

/** A public Telegram channel, from the preview Telegram itself publishes at t.me/s. */
export const readTelegram: SourceReader = async (source, options) => {
  const { page } = await readPolitely(`https://t.me/s/${encodeURIComponent(source.handle)}`);
  if (!page || page.status >= 400) return noRead('FAILED', 'PUBLIC_PAGE', 'Telegram could not be reached.');
  const items = telegramPosts(page.body).slice(-options.posts);
  if (items.length === 0) return noRead('UNREADABLE', 'PUBLIC_PAGE', 'This is not a public Telegram channel, so it has no preview to read.');
  const og = parseOpenGraph(page.body, page.url);
  const members = countIn(/counter_value">([^<]{1,20})<\/span>\s{0,5}<span class="counter_type">(?:subscribers|members)/.exec(page.body)?.[1] ?? '');
  return readOf('PUBLIC_PAGE', {
    profile: { name: og.title ?? source.handle, bio: og.description ?? '', picture_url: og.image ?? '' },
    metrics: { members, messages_per_week: perWeek(items.map((item) => item.published_at), options.now) },
    items,
  });
};

/** How many of these fell in the last four weeks, per week; null when none carries a date. */
export function perWeek(dates: readonly (Date | null)[], now: Date): number | null {
  const dated = dates.filter((date): date is Date => date !== null);
  if (dated.length === 0) return null;
  const weeks = 4;
  const recent = dated.filter((date) => now.getTime() - date.getTime() <= weeks * 7 * 86_400_000);
  return Math.round((recent.length / weeks) * 10) / 10;
}

export function telegramPosts(html: string) {
  return html
    .split(TELEGRAM_POST)
    .slice(1)
    .map((chunk) => {
      const id = chunk.slice(0, chunk.indexOf('"'));
      const start = chunk.indexOf('tgme_widget_message_text');
      const open = start === -1 ? -1 : chunk.indexOf('>', start);
      const end = open === -1 ? -1 : chunk.indexOf('</div>', open);
      const text = end === -1 ? '' : decodeHtmlEntities(chunk.slice(open + 1, end).replaceAll(/<[^<>]*>/g, ' ')).replaceAll(/\s+/g, ' ').trim();
      const views = countIn(/message_views">([^<]{1,20})</.exec(chunk)?.[1] ?? '');
      const at = /datetime="([^"]{1,40})"/.exec(chunk)?.[1];
      return postItem({ external_id: id, kind: 'POST', text, url: `https://t.me/${id}`, media_type: 'POST', published_at: dateOf(at), views });
    })
    .filter((item) => item.external_id);
}
