/**
 * The markup of an app's page that depends on the API: the Website portal's
 * tagline, highlights, promo video, about text and screenshots, the header's
 * numbers, and the Learning videos (player, details, playlist). One set of
 * string builders serves both writers, so the page never draws twice
 * differently: the HTML server fills the built page's slots with them
 * (lib/apps-route.ts), and the page script uses them only when the server
 * could not. Every author string is escaped.
 */
import { interpolate } from '@duncit/i18n';
import { formatTutorialDuration, playlistProgress } from '@duncit/utils';
import { escapeHtml, safeUrl } from '../scripts/content-format';
import type { AppPageCopy, LearningCopy } from './apps-copy';
import type { AppPageData, AppVideo } from '../scripts/apps/queries';

/** As many videos as the page lists (scripts/apps/page.ts asks for the same). */
export const APP_VIDEO_PAGE_SIZE = 50;

/** The built page's embedded JSON: its words, its app, and (once the server filled it) the API's data. */
export const COPY_ID = 'apps-copy';
export const APP_ID = 'apps-app';
export const DATA_ID = 'apps-data';

/** The data the server drew the page with, for the page script to start from. */
export interface EmbeddedAppData {
  page: AppPageData | null;
  videos: AppVideo[];
}

/** The parts of the built page the API's data replaces; each sits in a `data-app-slot="<name>"` element. */
export const APP_SLOTS = ['tagline', 'highlights', 'promo', 'about', 'screens', 'stats', 'learning'] as const;
export type AppSlot = (typeof APP_SLOTS)[number];
export type SlotHtml = Partial<Record<AppSlot, string>>;

export const slotStart = (name: AppSlot): string => `<!-- app:${name}:start -->`;
export const slotEnd = (name: AppSlot): string => `<!-- app:${name}:end -->`;
/** A slot's markers around its built content, for the .astro markup. */
export const slotHtml = (name: AppSlot, content = ''): string => `${slotStart(name)}${content}${slotEnd(name)}`;

/** Puts `content` between a slot's two markers; the page as it was when the slot is not there. */
export function fillSlot(html: string, name: AppSlot, content: string): string {
  const start = html.indexOf(slotStart(name));
  const end = html.indexOf(slotEnd(name));
  if (start === -1 || end < start) return html;
  return `${html.slice(0, start + slotStart(name).length)}${content}${html.slice(end)}`;
}

/** Every slot `slots` has content for, filled in the page's HTML. */
export function fillSlots(html: string, slots: SlotHtml): string {
  let out = html;
  for (const name of APP_SLOTS) {
    const content = slots[name];
    if (content !== undefined) out = fillSlot(out, name, content);
  }
  return out;
}

/** A web link, or a path on this site (the built feature graphic); anything else is dropped. */
const posterUrl = (value: string): string => (value.startsWith('/') && !value.startsWith('//') ? value : safeUrl(value));

const videoTag = (src: string, poster: string, label: string): string =>
  `<video controls playsinline preload="none" class="block aspect-video w-full rounded-card bg-frame object-contain" src="${escapeHtml(safeUrl(src))}"${
    poster ? ` poster="${escapeHtml(posterUrl(poster))}"` : ''
  } aria-label="${escapeHtml(label)}"></video>`;

/** The section headings' small capitals. */
export const KICKER = 'font-head text-xs font-extrabold tracking-[0.14em] text-ink-soft uppercase';

/** The Website portal's highlights, drawn like the built feature list. */
export const highlightsHtml = (items: readonly string[]): string =>
  items
    .map((text) => `<li class="flex items-start gap-2.5 text-[0.95rem] font-semibold text-ink"><i class="fa-solid fa-check mt-1 text-primary-ink" aria-hidden="true"></i>${escapeHtml(text)}</li>`)
    .join('');

/** The promo video under the header; the app's feature graphic is its poster when the portal has none. */
export function promoHtml(page: AppPageData, app: { name: string; feature: string }, copy: AppPageCopy): string {
  return `<section data-app-promo class="mt-8" aria-labelledby="appPromoHeading"><h2 id="appPromoHeading" class="${KICKER}">${escapeHtml(
    interpolate(copy.promoHeading, { name: app.name }),
  )}</h2><div data-app-promo-player class="mt-3">${videoTag(page.promo_video_url, page.promo_thumbnail_url || app.feature, app.name)}</div></section>`;
}

export const aboutHtml = (about: string, copy: AppPageCopy): string =>
  `<h2 class="${KICKER}">${escapeHtml(copy.aboutHeading)}</h2><p class="mt-3 leading-relaxed whitespace-pre-line text-ink">${escapeHtml(about)}</p>`;

/** A strip of real screenshots; nothing when there are none. */
export function screensHtml(shots: readonly string[], name: string, copy: AppPageCopy): string {
  if (shots.length === 0) return '';
  const alt = escapeHtml(interpolate(copy.screenAlt, { name }));
  const items = shots
    .map((src) => `<li class="shrink-0 snap-start"><img src="${escapeHtml(safeUrl(src))}" alt="${alt}" height="320" loading="lazy" class="h-72 w-auto rounded-card border border-line object-cover shadow-soft" /></li>`)
    .join('');
  return `<section class="mt-12" aria-labelledby="appScreensHeading"><h2 id="appScreensHeading" class="${KICKER}">${escapeHtml(copy.screens)}</h2><ul class="mt-3 flex snap-x gap-3 overflow-x-auto pb-3">${items}</ul></section>`;
}

/** One number in the header's strip. */
export const statHtml = (label: string, value: string): string =>
  `<div class="min-w-24 px-4 py-2"><dt class="text-[0.7rem] font-bold tracking-[0.08em] text-ink-soft uppercase">${escapeHtml(label)}</dt><dd class="font-head text-base font-extrabold text-ink">${escapeHtml(value)}</dd></div>`;

/** The slots the Website portal's page replaces; a slot left out keeps what the build drew. */
export function pageSlots(page: AppPageData | null, app: { name: string; feature: string }, copy: AppPageCopy): SlotHtml {
  if (!page) return {};
  const slots: SlotHtml = {};
  if (page.tagline) slots.tagline = escapeHtml(page.tagline);
  if (page.highlights.length > 0) slots.highlights = highlightsHtml(page.highlights);
  // The drawn phone steps aside for a real video or real screens.
  if (page.promo_video_url) slots.promo = promoHtml(page, app, copy);
  else if (page.screenshots.length > 0) slots.promo = '';
  if (page.about) slots.about = aboutHtml(page.about, copy);
  if (page.screenshots.length > 0) slots.screens = screensHtml(page.screenshots, app.name, copy);
  return slots;
}

export interface LearningView {
  videos: readonly AppVideo[];
  currentId: string;
  watched: ReadonlySet<string>;
}

/** The video a ?v= link names when the list has it, else the first. */
export const selectedVideoId = (videos: readonly AppVideo[], wanted: string | null): string =>
  wanted && videos.some((video) => video.id === wanted) ? wanted : (videos[0]?.id ?? '');

/** The lines under the player for the selected video. */
export function learningDetails(view: LearningView, copy: LearningCopy) {
  const video = view.videos.find((item) => item.id === view.currentId) ?? (view.videos[0] as AppVideo);
  const progress = playlistProgress(
    view.videos.map((item) => item.id),
    view.watched,
    video.id,
  );
  return {
    video,
    progress,
    title: video.title,
    meta: `${interpolate(copy.videoOf, { index: progress.index + 1, total: progress.total })} · ${formatTutorialDuration(video.duration_sec)}`,
    about: [
      interpolate(copy.language, { language: copy.languages[video.language] ?? video.language }),
      interpolate(copy.views, { views: video.view_count }),
    ],
  };
}

/** The playlist's items: thumbnail, title, views and length; the playing one tinted and marked current, a watched one ticked. */
export function playlistHtml(view: LearningView, copy: LearningCopy): string {
  return view.videos
    .map((video) => {
      const active = video.id === view.currentId;
      const tick = view.watched.has(video.id)
        ? `<i class="fa-solid fa-circle-check text-primary-ink" aria-hidden="true"></i><span class="sr-only">${escapeHtml(copy.watched)}</span>`
        : '';
      const thumb = video.thumbnail_url ? `<img class="h-full w-full object-cover" src="${escapeHtml(safeUrl(video.thumbnail_url))}" alt="" loading="lazy" width="112" height="63" />` : '';
      return `<li><button type="button" data-video-id="${escapeHtml(video.id)}"${active ? ' aria-current="true"' : ''} class="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition focus-visible:outline-2 focus-visible:outline-primary ${
        active ? 'bg-primary-light' : 'hover:bg-cream'
      }"><span class="relative block aspect-video w-24 shrink-0 overflow-hidden rounded-xl bg-frame">${thumb}<span class="absolute right-1 bottom-1 rounded-md bg-frame/85 px-1.5 font-head text-[0.7rem] font-bold text-white tabular-nums">${formatTutorialDuration(
        video.duration_sec,
      )}</span></span><span class="min-w-0 flex-1"><span class="line-clamp-2 block font-head text-sm font-extrabold ${active ? 'text-primary-ink' : 'text-ink'}">${escapeHtml(
        video.title,
      )}</span><span class="mt-0.5 flex items-center gap-1.5 text-xs text-ink-soft"><span>${escapeHtml(interpolate(copy.views, { views: video.view_count }))}</span>${tick}</span></span></button></li>`;
    })
    .join('');
}

const ICON_BUTTON =
  'inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-ink transition hover:border-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary';
const GRID = 'mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]';

const pill = (label: string, name: string, value: number, tone: string) =>
  `<li class="rounded-full px-2.5 py-0.5 text-xs font-bold ${tone}">${escapeHtml(label)} <span data-learning-${name} class="font-head font-extrabold">${value}</span></li>`;

function detailsHtml(view: LearningView, copy: LearningCopy): string {
  const { video, progress, title, meta, about } = learningDetails(view, copy);
  const pills = [
    pill(copy.done, 'done', progress.done, 'bg-primary-light text-primary-ink'),
    pill(copy.remaining, 'remaining', progress.remaining, 'border border-line text-ink'),
    pill(copy.total, 'total', progress.total, 'border border-line text-ink'),
  ].join('');
  return `<div class="min-w-0 lg:col-start-1"><div class="flex flex-wrap items-center gap-x-3 gap-y-2"><h3 data-learning-title class="font-head text-xl font-extrabold text-ink sm:text-2xl">${escapeHtml(
    title,
  )}</h3><ul class="flex flex-wrap gap-1.5">${pills}</ul></div><div class="mt-1 flex items-center gap-2"><p data-learning-meta class="text-sm font-semibold text-ink-soft">${escapeHtml(
    meta,
  )}</p><span class="ml-auto flex gap-1.5"><button type="button" data-learning-info class="${ICON_BUTTON}" aria-label="${escapeHtml(copy.info)}" title="${escapeHtml(
    copy.info,
  )}" aria-expanded="false" aria-controls="appLearningAbout"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button><button type="button" data-learning-save hidden class="${ICON_BUTTON}" title="${escapeHtml(
    copy.save,
  )}" aria-pressed="false"></button></span></div><div id="appLearningAbout" data-learning-about hidden class="mt-3 rounded-2xl bg-lilac p-4 text-sm text-ink">${about
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('')}</div><p data-learning-description class="mt-3 leading-relaxed whitespace-pre-line text-ink-soft">${escapeHtml(
    video.description,
  )}</p><div class="mt-4 flex justify-end"><button type="button" data-learning-next${
    progress.nextId === null ? ' disabled' : ''
  } class="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary-dark px-5 font-head text-sm font-extrabold text-white transition hover:bg-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50">${escapeHtml(
    copy.next,
  )}<i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button></div></div>`;
}

// On a wide screen the playlist sits beside the player in the same grid row and fills that row's
// height, so the list scrolls inside the player's height; on a phone it stacks under the player.
function readyHtml(view: LearningView, copy: LearningCopy): string {
  const video = learningDetails(view, copy).video;
  return `<div data-app-learning-body class="${GRID}"><div data-learning-player class="min-w-0">${videoTag(
    video.video_url,
    video.thumbnail_url,
    video.title,
  )}</div><aside class="relative min-w-0" aria-labelledby="appPlaylistHeading"><div class="flex max-h-96 flex-col overflow-hidden rounded-card border border-line bg-surface lg:absolute lg:inset-0 lg:max-h-none"><h3 id="appPlaylistHeading" class="px-4 pt-3 pb-2 ${KICKER}">${escapeHtml(
    copy.playlist,
  )} · ${view.videos.length}</h3><ol data-learning-list class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-2">${playlistHtml(view, copy)}</ol></div></aside>${detailsHtml(view, copy)}</div>`;
}

/** The Learning section's body: a skeleton while loading, a note when there are none, else the course layout. */
export function learningHtml(view: LearningView | 'loading', copy: LearningCopy): string {
  if (view === 'loading') {
    const rows = '<div class="skeleton h-16 rounded-2xl"></div>'.repeat(4);
    return `<div data-app-learning-loading class="${GRID}" role="status" aria-label="${escapeHtml(copy.loading)}"><div class="skeleton aspect-video rounded-card"></div><div class="flex flex-col gap-3">${rows}</div></div>`;
  }
  if (view.videos.length === 0) return `<p data-app-learning-empty class="mt-5 rounded-card border border-dashed border-line p-6 text-ink-soft">${escapeHtml(copy.empty)}</p>`;
  return readyHtml(view, copy);
}

/** The slots the Learning videos fill: the header's two numbers and the course. */
export function videoSlots(videos: readonly AppVideo[], wanted: string | null, copy: AppPageCopy): SlotHtml {
  const watched = new Set(videos.filter((video) => video.watched_by_me).map((video) => video.id));
  const views = videos.reduce((sum, video) => sum + video.view_count, 0);
  return {
    stats: `${statHtml(copy.stats.videos, String(videos.length))}${statHtml(copy.stats.views, String(views))}`,
    learning: learningHtml({ videos, currentId: selectedVideoId(videos, wanted), watched }, copy.learning),
  };
}
