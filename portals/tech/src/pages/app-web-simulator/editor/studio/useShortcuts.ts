import { useEffect, useRef } from 'react';

/** What each key does. A key with nothing to do is left to the browser. */
export interface Shortcuts {
  toggle: () => void;
  undo: () => void;
  redo: () => void;
  split: () => void;
  remove: () => void;
  /** Frames, one at a time or ten with Shift. */
  step: (frames: number) => void;
}

const BIG_STEP = 10;

const TYPING = 'input, textarea, select, [contenteditable="true"], [role="combobox"]';
/** A block or a slider moves by the arrow keys itself; so do tabs. */
const OWNS_ARROWS = '[data-own-arrows], [role="slider"], [role="tab"]';
/** Space presses a button. */
const OWNS_SPACE = 'button, a[href], [role="button"], [role="tab"]';

/** Ctrl or Command with a letter. */
function commandFor(event: KeyboardEvent, act: Shortcuts): (() => void) | null {
  const key = event.key.toLowerCase();
  if (key === 'y' || (key === 'z' && event.shiftKey)) return act.redo;
  return key === 'z' ? act.undo : null;
}

function plainKey(event: KeyboardEvent, target: HTMLElement, act: Shortcuts): (() => void) | null {
  const arrow = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (arrow !== undefined) return target.closest(OWNS_ARROWS) ? null : () => act.step(arrow * (event.shiftKey ? BIG_STEP : 1));
  if (event.key === ' ') return target.closest(OWNS_SPACE) ? null : act.toggle;
  if (event.key === 'Delete' || event.key === 'Backspace') return act.remove;
  return event.key.toLowerCase() === 's' && !event.altKey ? act.split : null;
}

/**
 * The editor's keys, listened for on the editor itself and never while somebody
 * is typing. Natively: the element is a region and not a control, so it carries
 * no key handler of its own.
 */
export function useShortcuts(element: HTMLElement | null, shortcuts: Shortcuts) {
  const latest = useRef(shortcuts);
  latest.current = shortcuts;
  useEffect(() => {
    if (!element) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest(TYPING)) return;
      const run = event.ctrlKey || event.metaKey ? commandFor(event, latest.current) : plainKey(event, target, latest.current);
      if (!run) return;
      event.preventDefault();
      run();
    };
    element.addEventListener('keydown', onKeyDown);
    return () => element.removeEventListener('keydown', onKeyDown);
  }, [element]);
}
