/** The apps pages' copy, data and built page that their code is run against. */
import { siteT } from '@duncit/brand/site-i18n';
import { appPageCopy } from '../apps-copy';
import { APP_ID, COPY_ID, DATA_ID, slotEnd, slotStart } from '../apps-render';
import { scriptJson } from '../apps-route';
import type { BuiltApp } from '../apps-seo';
import type { AppPageData, AppVideo } from '../../scripts/apps/queries';

/** The real shipped copy, so a key missing from the bundle shows up as itself. */
export const copy = appPageCopy(siteT);

export const appPage = (over: Partial<AppPageData> = {}): AppPageData => ({
  app_id: 'venue',
  tagline: 'Your venue, booked.',
  about: 'Run slots & payouts.',
  highlights: ['Accept slots', 'Track <payouts>'],
  screenshots: ['https://cdn.test/s1.webp'],
  promo_video_url: 'https://cdn.test/promo.mp4',
  promo_thumbnail_url: 'https://cdn.test/promo.jpg',
  promo_duration_sec: 75,
  updated_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

export const video = (over: Partial<AppVideo> = {}): AppVideo => ({
  id: 'v1',
  title: 'Accept a slot',
  description: 'How to accept a slot request.',
  language: 'en',
  video_url: 'https://cdn.test/v1.mp4',
  audio_versions: [],
  thumbnail_url: 'https://cdn.test/v1.jpg',
  duration_sec: 65,
  view_count: 12,
  comment_count: 2,
  watched_by_me: false,
  saved_by_me: false,
  created_at: '2026-11-20T08:00:00.000Z',
  ...over,
});

export const twoVideos = (): AppVideo[] => [video(), video({ id: 'v2', title: 'See payouts', language: 'hi', thumbnail_url: '', duration_sec: 3725, view_count: 3 })];

export const builtApp = (over: Partial<BuiltApp> = {}): BuiltApp => ({
  id: 'venue',
  name: 'Venue Studio',
  title: 'Venue Studio app',
  description: 'Run your venue on Duncit.',
  member: false,
  icon: '/apps/venue/icon.webp',
  feature: '/apps/venue/feature.webp',
  links: [
    { platform: 'android', url: 'https://play.google.com/store/apps/details?id=venue' },
    { platform: 'ios', url: null },
    { platform: 'web', url: null },
  ],
  ...over,
});

/** A built app page as the build writes it: meta markers, slots and the embedded JSON. */
export const builtPage = (app: BuiltApp = builtApp()): string =>
  [
    '<html><head><!-- meta:start --><title>Built</title><meta name="description" content="Built description" /><!-- meta:end --></head><body>',
    `<p data-app-slot="tagline">${slotStart('tagline')}Built tagline${slotEnd('tagline')}</p>`,
    `<ul data-app-slot="highlights">${slotStart('highlights')}<li>Built feature</li>${slotEnd('highlights')}</ul>`,
    `<dl data-app-slot="stats">${slotStart('stats')}${slotEnd('stats')}</dl>`,
    `<div data-app-slot="promo">${slotStart('promo')}Drawn phone${slotEnd('promo')}</div>`,
    `<div data-app-slot="about">${slotStart('about')}${slotEnd('about')}</div>`,
    `<div data-app-slot="screens">${slotStart('screens')}${slotEnd('screens')}</div>`,
    `<div data-app-slot="learning">${slotStart('learning')}skeleton${slotEnd('learning')}</div>`,
    `<script type="application/json" id="${COPY_ID}">${scriptJson(copy)}</script>`,
    `<script type="application/json" id="${APP_ID}">${scriptJson(app)}</script>`,
    `<script type="application/json" id="${DATA_ID}">null</script>`,
    '</body></html>',
  ].join('');
