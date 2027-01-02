import { useSyncExternalStore } from 'react';
import { VENUE_TOAST_ROOM_VAR } from '@duncit/ui/floating-bar';

/** For a `calc`: the room the waiting-requests card takes, 0 while there is none. */
export const VENUE_TOAST_ROOM = `var(${VENUE_TOAST_ROOM_VAR}, 0px)`;

/** The open list's height, for what must stay above the whole card (snackbars). */
export const VENUE_TOAST_LIST_VAR = '--duncit-venue-toast-list';

/** Publishes the open list's height for as long as it is open. */
export const publishListHeight = (node: HTMLElement | null) => {
  const root = document.documentElement;
  // Attach always hands a node: the cleanup below is what runs on detach.
  root.style.setProperty(VENUE_TOAST_LIST_VAR, `${(node as HTMLElement).offsetHeight}px`);
  return () => {
    root.style.removeProperty(VENUE_TOAST_LIST_VAR);
  };
};

const listeners = new Set<() => void>();
const rooms = new Map<string, number>();
let room = 0;

/**
 * A card says how much room it takes; two cards (a host's and a venue's) stack,
 * so their rooms add up. Floating bars read it from the CSS variable; the bottom
 * menu, which publishes plain numbers, reads the hook.
 */
export function setVenueToastRoom(px: number, card = 'venue-request-toast'): void {
  rooms.set(card, px);
  const total = [...rooms.values()].reduce((sum, value) => sum + value, 0);
  if (total === room) return;
  room = total;
  const root = document.documentElement;
  if (total) root.style.setProperty(VENUE_TOAST_ROOM_VAR, `${total}px`);
  else root.style.removeProperty(VENUE_TOAST_ROOM_VAR);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useVenueToastRoom = (): number => useSyncExternalStore(subscribe, () => room);
