import { useEffect, useRef, type RefObject } from 'react';
import { useLocation } from 'react-router';

/**
 * Chat screens keep their own scroll: a conversation opens on its latest
 * message, and moving between chats must not throw the page back to the top.
 * Matched on whole path segments, so `/chats/recent`, `/venues/chats`,
 * `/venues/pods/:id/chat`, `/openwa/chats`, `/c/:conversationId`,
 * `/live-chat`, `/messages` and one network's `/dms/:network` all count.
 * The DM overview and its comments, followers and automation pages are lists.
 */
const CHAT_PATHS: readonly RegExp[] = [
  /(^|\/)(chats?|live-chat|messages)(\/|$)/,
  /^\/c\/[^/]+/,
  /^\/dms\/(?!(comments|followers|automation)(\/|$))[^/]+/,
];

export function isChatPath(pathname: string): boolean {
  return CHAT_PATHS.some((pattern) => pattern.test(pathname));
}

/**
 * Puts the page scroller back at the top when the route changes.
 *
 * The portal shell is a fixed viewport whose `<main>` is the one scroller, and
 * it outlives every page. Without this, scrolling to the bottom of one page and
 * opening another left the new page scrolled to the bottom too.
 *
 * Keyed on the PATHNAME only, like `useRouteFocus`: a tab or filter written to
 * the query string is the same page and keeps its place. Chat screens are left
 * alone (see `isChatPath`).
 */
export function useRouteScrollTop(scroller: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const node = scroller.current;
    if (!node || isChatPath(pathname)) return;
    node.scrollTop = 0;
  }, [pathname, scroller]);
}
