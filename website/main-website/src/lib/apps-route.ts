/**
 * What the site server answers for /apps/<slug>: the app's built page, filled
 * with what the API knows right now (the Website portal's words, promo video,
 * screenshots and Learning videos), its own title, description, canonical and
 * structured data — so a crawler reads the whole page without running a
 * script. The slug is the app's live name (studioApps), so a renamed app moves
 * with a permanent redirect, as does the old /apps/<id> address. An unknown
 * slug is a 404. When the API cannot be asked the built page goes out as it is
 * (still the app's page, with its build-time copy) and its script loads the rest.
 */
import { injectSiteMeta } from '@duncit/brand/site-meta';
import { WEBSITE_STUDIO_APPS_QUERY, type SiteStudioApp } from '@duncit/brand/studio-apps';
import type { AppPageCopy } from './apps-copy';
import { APP_PAGE, APP_VIDEOS, type AppPageData, type AppVideo } from '../scripts/apps/queries';
import { APPS_MANIFEST, appDetailPath, appSlug, appSlugFromPath, MEMBER_APP, type AppsManifestItem } from './apps-page';
import { APP_ID, APP_VIDEO_PAGE_SIZE, COPY_ID, DATA_ID, fillSlots, pageSlots, videoSlots, type EmbeddedAppData } from './apps-render';
import { appJsonLdScript, appMetaTags, type BuiltApp } from './apps-seo';

export interface AppsContext {
  siteUrl: string;
  readPage: (urlPath: string) => string | null;
  ask: <T>(query: string, variables?: Record<string, unknown>) => Promise<T | null>;
  branding: () => Promise<{ name: string; logoUrl: string | null }>;
}

/** Not an app page; nothing there (404); go elsewhere (301); or the HTML to send. */
export type AppsAnswer = 'NONE' | 'MISSING' | { redirect: string } | { html: string };

/** The JSON one of the page's `<script type="application/json" id=…>` holds; null when it is missing or unreadable. */
export function embeddedJson<T>(html: string, id: string): T | null {
  const json = new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(html)?.[1];
  if (!json) return null;
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

/** JSON made safe inside a `<script>` element. */
export const scriptJson = (value: unknown): string => JSON.stringify(value).replaceAll('<', String.raw`\u003c`);

const setEmbedded = (html: string, id: string, value: unknown): string =>
  html.replace(new RegExp(`(<script[^>]*id="${id}"[^>]*>)[\\s\\S]*?(</script>)`), (_match, open: string, close: string) => `${open}${scriptJson(value)}${close}`);

function readManifest(context: AppsContext): AppsManifestItem[] | null {
  const raw = context.readPage(APPS_MANIFEST);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AppsManifestItem[];
  } catch {
    return null;
  }
}

/** Each built app's slug now: a studio's from its live name when the API answered, else the one it was built under. */
async function liveSlugs(manifest: readonly AppsManifestItem[], context: AppsContext): Promise<Map<string, string>> {
  const data = await context.ask<{ studioApps: SiteStudioApp[] | null }>(WEBSITE_STUDIO_APPS_QUERY);
  const names = new Map((data?.studioApps ?? []).map((app) => [app.studio, app.name.trim()]));
  const taken = new Set<string>();
  const slugs = new Map<string, string>();
  for (const item of manifest) {
    const name = item.id === MEMBER_APP ? '' : (names.get(item.id) ?? '');
    const base = name ? appSlug(item.id, name) : item.slug;
    const slug = taken.has(base) ? `${base}-${item.id}` : base;
    taken.add(slug);
    slugs.set(item.id, slug);
  }
  return slugs;
}

async function fill(html: string, app: BuiltApp, url: string, wanted: string | null, context: AppsContext): Promise<string> {
  const copy = embeddedJson<AppPageCopy>(html, COPY_ID);
  if (!copy) return html;
  const [pageData, videoData] = await Promise.all([
    context.ask<{ publicAppPage: AppPageData | null }>(APP_PAGE, { app_id: app.id }),
    context.ask<{ publicAppVideos: { rows: AppVideo[] } }>(APP_VIDEOS, { app_id: app.id, page: 1, page_size: APP_VIDEO_PAGE_SIZE }),
  ]);
  const page = pageData?.publicAppPage ?? null;
  const videos = videoData?.publicAppVideos.rows ?? null;
  let out = fillSlots(html, pageSlots(page, app, copy));
  if (videos) {
    out = fillSlots(out, videoSlots(videos, wanted, copy));
    // The page script starts from what is drawn here; without the list it asks the API itself.
    out = setEmbedded(out, DATA_ID, { page, videos } satisfies EmbeddedAppData);
  }
  const { name: siteName } = await context.branding();
  const seo = { app, page, videos: videos ?? [], url, siteUrl: context.siteUrl, siteName, crumbs: copy.crumbs };
  return injectSiteMeta(out, appMetaTags(seo)).replace('</head>', () => `${appJsonLdScript(seo)}</head>`);
}

export async function appsAnswer(pathname: string, search: string, context: AppsContext): Promise<AppsAnswer> {
  const wanted = appSlugFromPath(pathname);
  if (!wanted) return 'NONE';
  const manifest = readManifest(context);
  if (!manifest) return 'NONE';
  const slugs = await liveSlugs(manifest, context);
  const item = manifest.find((candidate) => slugs.get(candidate.id) === wanted);
  if (!item) {
    const moved = manifest.find((candidate) => candidate.slug === wanted || candidate.id === wanted);
    return moved ? { redirect: `${appDetailPath(slugs.get(moved.id) as string)}${search}` } : 'MISSING';
  }
  const html = context.readPage(appDetailPath(item.slug));
  const app = html ? embeddedJson<BuiltApp>(html, APP_ID) : null;
  if (!html || !app) return 'MISSING';
  const url = `${context.siteUrl}${appDetailPath(wanted)}`;
  return { html: await fill(html, app, url, new URLSearchParams(search).get('v'), context) };
}
