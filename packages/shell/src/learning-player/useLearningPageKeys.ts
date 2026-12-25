import { useEffect, useRef, type RefObject } from 'react';
import { keyBelongsToPage, keyBelongsToPlayer, learningKeyFor } from './learningKeys';

interface Args {
  /** The player's frame: keys pressed inside it are its own handler's. */
  frameRef: RefObject<HTMLElement | null>;
  enabled: boolean;
  onKeyDown: (event: KeyboardEvent) => void;
}

/**
 * The player's shortcuts from anywhere else on the page: the title, the
 * playlist, the empty space. Text boxes, menus, dialogs and drawers keep their
 * keys, and so do the keys that scroll the page.
 */
export function useLearningPageKeys({ frameRef, enabled, onKeyDown }: Args) {
  const handler = useRef(onKeyDown);
  handler.current = onKeyDown;

  useEffect(() => {
    if (!enabled) return undefined;
    const listener = (event: KeyboardEvent) => {
      if (event.defaultPrevented || frameRef.current?.contains(event.target as Node | null)) return;
      // Typing elsewhere is no business of the player's: it must not even wake its controls.
      if (keyBelongsToPage(event.target, event.key) || !keyBelongsToPlayer(event.target, event.key) || !learningKeyFor(event)) return;
      handler.current(event);
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [enabled, frameRef]);
}
