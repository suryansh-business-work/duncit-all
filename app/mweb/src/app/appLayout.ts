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

/** Your own profile and Profile Settings, pushed screens as on native. */
const isOwnProfileRoute = (pathname: string) =>
  /^\/(profile|account)\/?$/.test(pathname);

/** The Pod Shop and a product page run edge to edge, with their own top bar. */
export const isPodShopRoute = (pathname: string): boolean =>
  /^\/(shop|product\/[^/]+)\/?$/.test(pathname);

/** A club's, a pod's and a venue's page, Pod History with its booking, and the
 * pod editors: native pushes each over the tabs with its own back bar. */
const isPushedRoute = (pathname: string) =>
  /^\/((venue|club)\/[^/]+|club\/[^/]+\/pod\/[^/]+|pod-history(\/[^/]+)?)\/?$/.test(
    pathname,
  ) || isCreatePodRoute(pathname);

/** The menu, Ask Duncit, your profile and its settings, the Pod Shop screens and
 * the pushed pages carry their own title bar and take the whole screen: no app
 * header and no bottom bar. */
export const ownsScreen = (pathname: string): boolean =>
  isPushedRoute(pathname) ||
  pathname === '/menu' || pathname === '/menu/' || isAskDuncitRoute(pathname) ||
  isOwnProfileRoute(pathname) ||
  isPodShopRoute(pathname) ||
  /^\/product-checkout\/?$/.test(pathname);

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

/** The tab screens (native pads them 16) and the pages whose first block bleeds
 * to the top edge with its own -16 margin. */
const FULL_TOP =
  /^\/((explore|clubs|venues|cart)\/?|(profile|account)\/?|ask-duncit(\/.*)?|city-launch\/[^/]+|club\/[^/]+(\/pod\/[^/]+)?\/?)?$/;

/** The space over a page's first line, in theme units: a pushed page starts 8px
 * under the top, as native's back bar does; the rest keep 16px. */
export const pageTopPadding = (pathname: string): number =>
  FULL_TOP.test(pathname) ? 2 : 1;

/** What the page region reserves for the bottom bar on this route. */
export function bottomNavReserve(showBottomNav: boolean, pathname: string): string {
  // The nav is hidden there, but the page still needs room under its own sticky bar.
  if (isHostCreatePodRoute(pathname)) return BOTTOM_NAV_CONTENT_OFFSET;
  if (!showBottomNav) return '0px';
  return isFullHeightRoute(pathname) ? BOTTOM_NAV_HEIGHT : BOTTOM_NAV_CONTENT_OFFSET;
}
