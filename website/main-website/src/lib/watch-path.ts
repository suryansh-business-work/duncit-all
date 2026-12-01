/**
 * Addresses of a shared marketing video: /watch/<slug>.
 *
 * Every video is drawn by one built page (pages/watch/video.astro), which the
 * HTML server (server/main.ts) serves at the video's own address with that
 * video's card, or a 404 once the API says it is not public.
 */

/** The built page every video is drawn by. Its own address is never a video. */
export const WATCH_SHELL = '/watch/video';

/** The slugs the API mints: lowercase words and digits joined by single dashes. */
const WATCH_PATTERN = /^\/watch\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;

export const watchPath = (slug: string): string => `/watch/${slug}`;

/** The video a /watch/<slug> address names; '' for any other address, the shell's own included. */
export function watchSlugFromPath(pathname: string): string {
  const slug = WATCH_PATTERN.exec(pathname)?.[1] ?? '';
  return watchPath(slug) === WATCH_SHELL ? '' : slug;
}

export const isWatchShell = (pathname: string): boolean => pathname.replace(/\/+$/, '') === WATCH_SHELL;
