/**
 * duncit.com/apps/<slug> in the browser. The site server normally sends the
 * page already filled from the API (lib/apps-route.ts) and embeds what it drew
 * with in #apps-data; the players, subtitles, comments and sign-in are then
 * started on that markup, so nothing is drawn twice. When the server could not
 * ask the API (or under `astro dev`), the same renderers (lib/apps-render.ts)
 * draw it here. With the API down here too, the built page stays as it is and
 * the Learning section steps aside.
 */
import { fireAndForget, logs } from '@duncit/logs';
import { appDetailPath } from '../../lib/apps-page';
import { APP_SLOTS, APP_VIDEO_PAGE_SIZE, COPY_ID, DATA_ID, pageSlots, videoSlots, type EmbeddedAppData, type SlotHtml } from '../../lib/apps-render';
import { createPlayer } from '../video-player/player';
import { askApi } from './api';
import type { AppPageCopy } from '../../lib/apps-copy';
import { startLearning } from './learning';
import { createSignIn } from './otp';
import { APP_PAGE, APP_VIDEOS, type AppPageData, type AppVideo } from './queries';
import { shareLink } from './share';
import { loadCaptions } from './video-actions';

interface PageContext {
  root: HTMLElement;
  url: string;
  appId: string;
  slug: string;
  name: string;
  /** The feature graphic: the promo poster when the portal has none. */
  feature: string;
  origin: string;
  copy: AppPageCopy;
}

const part = (root: ParentNode, name: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-app-${name}]`);

/** The JSON a `<script type="application/json" id=…>` on the page holds; null when it is empty or missing. */
export function pageJson<T>(id: string): T | null {
  const text = document.getElementById(id)?.textContent ?? '';
  return text.trim() ? (JSON.parse(text) as T | null) : null;
}

function startPromo(ctx: PageContext, page: AppPageData | null): void {
  const mount = part(ctx.root, 'promo-player');
  if (!mount || !page?.promo_video_url) return;
  const player = createPlayer(mount, ctx.copy.player, { loadCaptions: (id) => loadCaptions(ctx.url, 'APP_PROMO', id) });
  player.load({ id: page.app_id, src: page.promo_video_url, poster: page.promo_thumbnail_url || ctx.feature, title: ctx.name });
  player.setShare(() => fireAndForget(shareLink(`${ctx.origin}${appDetailPath(ctx.slug)}`, ctx.name, ctx.copy), logs.website.duncit, 'apps', 'share'));
}

/** Draws over each built slot (`data-app-slot`) the page has, with what the API gave. */
export function drawSlots(root: ParentNode, slots: SlotHtml): void {
  for (const name of APP_SLOTS) {
    const target = root.querySelector<HTMLElement>(`[data-app-slot="${name}"]`);
    const content = slots[name];
    if (target && content !== undefined) target.innerHTML = content;
  }
}

async function fetchVideos(ctx: PageContext): Promise<AppVideo[]> {
  const { publicAppVideos } = await askApi<{ publicAppVideos: { rows: AppVideo[] } }>(ctx.url, APP_VIDEOS, { app_id: ctx.appId, page: 1, page_size: APP_VIDEO_PAGE_SIZE });
  return publicAppVideos.rows;
}

/** Asks the API for what the server could not draw; null for videos the API would not give. */
async function fetchData(ctx: PageContext): Promise<{ page: AppPageData | null; videos: AppVideo[] | null }> {
  const [page, videos] = await Promise.allSettled([askApi<{ publicAppPage: AppPageData | null }>(ctx.url, APP_PAGE, { app_id: ctx.appId }), fetchVideos(ctx)]);
  if (page.status === 'rejected') console.warn('app page not loaded', page.reason);
  if (videos.status === 'rejected') console.warn('learning videos not loaded', videos.reason);
  return { page: page.status === 'fulfilled' ? page.value.publicAppPage : null, videos: videos.status === 'fulfilled' ? videos.value : null };
}

export async function bootAppPage(root: HTMLElement): Promise<void> {
  const ctx: PageContext = {
    root,
    url: root.dataset.graphqlUrl ?? '',
    appId: root.dataset.appId ?? '',
    slug: root.dataset.appSlug ?? '',
    name: root.dataset.appName ?? '',
    feature: root.dataset.appFeature ?? '',
    origin: (root.dataset.origin ?? '').replace(/\/+$/, ''),
    copy: pageJson<AppPageCopy>(COPY_ID) as AppPageCopy,
  };
  const signIn = createSignIn(document.querySelector('[data-otp-dialog]') as HTMLDialogElement, ctx.url, ctx.copy.otp);
  const learning = part(root, 'learning') as HTMLElement;
  const embedded = pageJson<EmbeddedAppData>(DATA_ID);
  const data = embedded ?? (await fetchData(ctx));
  if (!embedded) drawSlots(root, pageSlots(data.page, ctx, ctx.copy));
  startPromo(ctx, data.page);

  if (!data.videos) {
    learning.hidden = true;
    return;
  }
  const videos = data.videos;
  if (!embedded) drawSlots(root, videoSlots(videos, new URLSearchParams(location.search).get('v'), ctx.copy));
  if (videos.length === 0) return;
  startLearning(learning, videos, { url: ctx.url, appId: ctx.appId, slug: ctx.slug, origin: ctx.origin, copy: ctx.copy, signIn, reload: () => fetchVideos(ctx) });
}
