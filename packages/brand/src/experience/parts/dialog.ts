import { el } from '../el';
import type { Stage } from '../stage';
import { headingId } from './words';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), video[controls], summary';

/** Keeps Tab inside an open dialog. */
function trap(dialog: HTMLElement, event: KeyboardEvent): void {
  if (event.key !== 'Tab') return;
  const stops = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)];
  const edge = event.shiftKey ? stops[0] : stops.at(-1);
  if (!edge?.isSameNode(document.activeElement)) return;
  event.preventDefault();
  (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
}

/**
 * Opens a dialog over the page. Escape, a press outside it and its cross all
 * close it; focus goes back to where it was. A dialog can always be closed.
 */
export function openDialog(stage: Stage, className: string, ...content: (HTMLElement | null)[]): HTMLElement {
  const opener = document.activeElement;
  const dialog = el('dialog', { class: `wx wx-dialog ${className}`, 'aria-modal': 'true', 'aria-labelledby': headingId(stage) }, ...content);
  document.body.append(stage.bag.node(dialog));
  stage.bag.on(dialog, 'cancel', (event) => {
    event.preventDefault();
    stage.close();
  });
  stage.bag.on(dialog, 'click', (event) => {
    if (event.target === dialog) stage.close();
  });
  stage.bag.on<KeyboardEvent>(dialog, 'keydown', (event) => trap(dialog, event));
  stage.bag.add(() => {
    dialog.close();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
  });
  dialog.showModal();
  return dialog;
}
