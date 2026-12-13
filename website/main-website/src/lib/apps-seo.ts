/**
 * An app page's search and share card: the head tags (title, description,
 * canonical, Open Graph / Twitter) and its structured data — the app as a
 * SoftwareApplication, its promo and Learning videos as VideoObjects, and
 * Home › Apps › <name> as a BreadcrumbList.
 */
import { buildSiteMetaTags } from '@duncit/brand/site-meta';
import type { AppPlatform } from './apps-page';
import type { AppPageData, AppVideo } from '../scripts/apps/queries';

/** What the built page says about its app (embedded by pages/apps/[slug].astro). */
export interface BuiltApp {
  id: string;
  name: string;
  /** The page title the build gave it ("Venue Studio app"). */
  title: string;
  description: string;
  member: boolean;
  icon: string;
  feature: string;
  links: { platform: AppPlatform; url: string | null }[];
}

export interface AppSeoInput {
  app: BuiltApp;
  page: AppPageData | null;
  videos: readonly AppVideo[];
  /** The page's canonical address, without ?v=. */
  url: string;
  siteUrl: string;
  siteName: string;
  /** Text the Home and Apps crumbs are called. */
  crumbs: { home: string; apps: string };
}

const OS: Record<AppPlatform, string | null> = { android: 'Android', ios: 'iOS', web: null };

/** Seconds as an ISO-8601 duration (PT1M5S); PT0S for none. */
export function isoDuration(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const parts = `${hours ? `${hours}H` : ''}${minutes ? `${minutes}M` : ''}${seconds || safe === 0 ? `${seconds}S` : ''}`;
  return `PT${parts}`;
}

const absolute = (siteUrl: string, path: string): string => (path.startsWith('http') ? path : `${siteUrl}${path}`);

/** The line a search result shows: the portal's tagline, else its about text, else the built description. */
export const appDescription = (input: Pick<AppSeoInput, 'app' | 'page'>): string =>
  input.page?.tagline || input.page?.about.slice(0, 300) || input.app.description;

/** The share picture: the promo video's poster, else the app's feature graphic. */
export const appImage = (input: Pick<AppSeoInput, 'app' | 'page' | 'siteUrl'>): string =>
  input.page?.promo_thumbnail_url || absolute(input.siteUrl, input.app.feature);

export function appMetaTags(input: AppSeoInput): string {
  return buildSiteMetaTags({
    title: input.app.title,
    description: appDescription(input),
    url: input.url,
    siteName: input.siteName,
    imageUrl: appImage(input),
    largeImage: true,
  });
}

const videoObject = (name: string, description: string, thumbnail: string, uploadDate: string | null, seconds: number, contentUrl: string, pageUrl: string) => ({
  '@type': 'VideoObject',
  name,
  description: description || name,
  thumbnailUrl: thumbnail || undefined,
  uploadDate: uploadDate || undefined,
  duration: isoDuration(seconds),
  contentUrl,
  embedUrl: pageUrl,
});

export function appJsonLd(input: AppSeoInput): Record<string, unknown> {
  const { app, page, url } = input;
  const stores = app.links.filter((link) => link.url !== null && link.platform !== 'web');
  const systems = app.links.map((link) => OS[link.platform]).filter((name): name is string => name !== null);
  const software = {
    '@type': 'SoftwareApplication',
    name: app.name,
    description: appDescription(input),
    url,
    image: absolute(input.siteUrl, app.icon),
    operatingSystem: systems.join(', '),
    applicationCategory: app.member ? 'SocialNetworkingApplication' : 'BusinessApplication',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
    downloadUrl: stores.map((link) => link.url),
    installUrl: stores[0]?.url ?? undefined,
    screenshot: page && page.screenshots.length > 0 ? page.screenshots : [absolute(input.siteUrl, app.feature)],
    publisher: { '@type': 'Organization', name: input.siteName, url: input.siteUrl },
  };
  const videos = input.videos.map((video) =>
    videoObject(video.title, video.description, video.thumbnail_url, video.created_at, video.duration_sec, video.video_url, `${url}?v=${encodeURIComponent(video.id)}`),
  );
  const promo = page?.promo_video_url
    ? [videoObject(app.name, appDescription(input), page.promo_thumbnail_url, page.updated_at, page.promo_duration_sec, page.promo_video_url, url)]
    : [];
  const breadcrumbs = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: input.crumbs.home, item: `${input.siteUrl}/` },
      { '@type': 'ListItem', position: 2, name: input.crumbs.apps, item: `${input.siteUrl}/apps` },
      { '@type': 'ListItem', position: 3, name: app.name, item: url },
    ],
  };
  return { '@context': 'https://schema.org', '@graph': [software, breadcrumbs, ...promo, ...videos] };
}

/** `<` is escaped, so no author's text can close the script tag. */
export const appJsonLdScript = (input: AppSeoInput): string =>
  `<script type="application/ld+json">${JSON.stringify(appJsonLd(input)).replaceAll('<', String.raw`\u003c`)}</script>`;
