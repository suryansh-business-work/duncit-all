import { useEffect, useRef } from 'react';
import type { MenuAnchor } from './MessageMenu';

/**
 * Opens a message's menu where it was right-clicked (or where the menu key was
 * pressed on its More button, which is inside the row this is put on). The
 * button is the control; a right-click anywhere on the message is its shortcut.
 */
export function useRightClick<T extends HTMLElement>(open: (at: MenuAnchor) => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      open({ top: event.clientY, left: event.clientX });
    };
    element?.addEventListener('contextmenu', onContextMenu);
    return () => element?.removeEventListener('contextmenu', onContextMenu);
  }, [open]);
  return ref;
}
