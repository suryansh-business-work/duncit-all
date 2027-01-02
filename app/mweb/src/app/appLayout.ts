import { TUTORIALS_PATH } from '@duncit/utils';

export const APP_SHELL_MAX_WIDTH = 1023;

/** The id of the app shell's page region — the skip link's target. */
export const MAIN_CONTENT_ID = 'main-content';

/** Space a scrolling page keeps under its content: the bottom bar plus a gap
 * so the last row does not sit flush on it (BottomNav measures both). */
const BOTTOM_NAV_CONTENT_OFFSET = 'var(--duncit-bottom-nav-content-offset, 148px)';
/** The bottom bar's own height. */
const BOTTOM_NAV_HEIGHT = 'var(--duncit-bottom-nav-height, 64px)';

/** Ask Duncit: a new chat, or one with its own address. */
const isAskDuncitRoute = (pathname: string) => /^\/ask-duncit(\/|$)/.test(pathname);

/** The menu and Ask Duncit carry their own title bar and take the whole screen:
 * no app header and no bottom bar. */
export const ownsScreen = (pathname: string): boolean => pathname === '/menu' || pathname === '/menu/' || isAskDuncitRoute(pathname);

/** What tells one page from another for the page wrapper's key. A new Ask Duncit
 * chat gets its address with the first answer: it is the same page, and a fresh
 * one there threw away the answer that had begun to stream. */
export const pageKey = (pathname: string): string => (isAskDuncitRoute(pathname) ? '/ask-duncit' : pathname);

/** A chat room (a pod's, a club's or a venue thread), Ask Duncit and the Learnings reel are
 * full-height pages that end right on top of the bottom bar, not scrolling pages
 * that need the breathing gap. */
export const isFullHeightRoute = (pathname: string) =>
  /^\/(chats|venue-chat)\/.+/.test(pathname) || isAskDuncitRoute(pathname) || pathname === TUTORIALS_PATH || pathname === `${TUTORIALS_PATH}/`;

/** A page that creates a pod: the host's (with its draft id or before it has
 * one) and the Club Admin's New Pod, ordinary or Auto Pod. The pod's place is
 * set on the page itself, so the header offers no city switch here. Native
 * twins: CreatePodScreen and ClubPodEditorScreen, which have no app header. */
export const isCreatePodRoute = (pathname: string) =>
  /^\/(create-pod|clubs\/[^/]+\/(auto-)?pods\/new)(\/|$)/.test(pathname);

/**
 * The host's Create a Pod: a form whose sticky Back / Next bar REPLACES the
 * bottom nav rather than stacking on it (two bars would eat the screen).
 */
export const isHostCreatePodRoute = (pathname: string) => /^\/create-pod(\/|$)/.test(pathname);

/** What the page region reserves for the bottom bar on this route. */
export function bottomNavReserve(showBottomNav: boolean, pathname: string): string {
  // The nav is hidden there, but the page still needs room under its own sticky bar.
  if (isHostCreatePodRoute(pathname)) return BOTTOM_NAV_CONTENT_OFFSET;
  if (!showBottomNav) return '0px';
  return isFullHeightRoute(pathname) ? BOTTOM_NAV_HEIGHT : BOTTOM_NAV_CONTENT_OFFSET;
}
