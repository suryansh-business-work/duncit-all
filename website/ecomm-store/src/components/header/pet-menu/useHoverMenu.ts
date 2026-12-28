import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';

/** Long enough that a mouse crossing the row opens nothing, and one cutting a corner closes nothing. */
const OPEN_MS = 120;
const CLOSE_MS = 220;

/**
 * Which of a row's menus is open. A mouse opens one by resting on it and closes
 * it by leaving; a tap or a key press opens and closes; Escape closes and puts
 * the focus back on its button; focus moving out closes it too.
 */
export function useHoverMenu() {
  const [open, setOpen] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const buttons = useRef(new Map<string, HTMLElement>());
  const after = (ms: number, id: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(id), ms);
  };
  const show = (id: string) => {
    clearTimeout(timer.current);
    setOpen(id);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    open,
    close: () => show(''),
    /** On the button of menu `id`. */
    trigger: (id: string) => ({
      ref: (node: HTMLElement | null) => {
        if (node) buttons.current.set(id, node);
      },
      'aria-expanded': open === id,
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType === 'mouse') after(OPEN_MS, id);
      },
      // `detail` counts a pointer's clicks: 0 is a key press. A mouse has opened it already by resting there.
      onClick: (event: MouseEvent) => show(open === id && event.detail === 0 ? '' : id),
    }),
    /** On the element around every button and the open panel. */
    region: {
      onPointerEnter: () => clearTimeout(timer.current),
      onPointerLeave: (event: PointerEvent) => {
        if (event.pointerType === 'mouse') after(CLOSE_MS, '');
      },
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || !open) return;
        buttons.current.get(open)?.focus();
        show('');
      },
      onBlur: (event: FocusEvent<HTMLElement>) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) show('');
      },
    },
  };
}
