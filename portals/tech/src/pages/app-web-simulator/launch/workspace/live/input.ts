/**
 * A person's hand on the live picture, as the simulator worker takes it
 * (simulator/src/browser/input.ts): positions in the page's own CSS pixels.
 */

export interface Viewport {
  width: number;
  height: number;
}

export interface TouchPoint {
  x: number;
  y: number;
  id: number;
}

export type InputEvent =
  | { kind: 'MOUSE'; action: 'move' | 'down' | 'up'; x: number; y: number; button: 'left' | 'middle' | 'right' }
  | { kind: 'WHEEL'; x: number; y: number; dx: number; dy: number }
  | { kind: 'TOUCH'; action: 'start' | 'move' | 'end' | 'cancel'; points: TouchPoint[] }
  | { kind: 'PINCH'; x: number; y: number; scale: number }
  | { kind: 'KEY'; action: 'down' | 'up'; key: string }
  | { kind: 'TEXT'; text: string };

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Where on the page a place on the drawn picture is, whatever size it is drawn at. */
export function toViewport(at: { clientX: number; clientY: number }, box: Box, viewport: Viewport): { x: number; y: number } {
  const along = (offset: number, length: number, size: number): number => (length > 0 ? clamp(Math.round((offset / length) * size), 0, size) : 0);
  return { x: along(at.clientX - box.left, box.width, viewport.width), y: along(at.clientY - box.top, box.height, viewport.height) };
}

/** The keys the picture passes on. Tab is not one: it must always be able to leave the picture. */
export const PICTURE_KEYS: ReadonlySet<string> = new Set([
  'Enter',
  'Escape',
  'Backspace',
  'Delete',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

const MAX_WHEEL = 5_000;

/** Two events as one, when the second only continues the first; null when both must be sent. */
export function merged(last: InputEvent | undefined, next: InputEvent): InputEvent | null {
  if (last?.kind === 'MOUSE' && next.kind === 'MOUSE' && last.action === 'move' && next.action === 'move') return next;
  if (last?.kind === 'TOUCH' && next.kind === 'TOUCH' && last.action === 'move' && next.action === 'move') return next;
  if (last?.kind !== 'WHEEL' || next.kind !== 'WHEEL') return null;
  return { ...next, dx: clamp(last.dx + next.dx, -MAX_WHEEL, MAX_WHEEL), dy: clamp(last.dy + next.dy, -MAX_WHEEL, MAX_WHEEL) };
}

/** Movement, which may wait for the next beat. Everything else goes at once. */
export function isMovement(event: InputEvent): boolean {
  if (event.kind === 'WHEEL') return true;
  return (event.kind === 'MOUSE' || event.kind === 'TOUCH') && event.action === 'move';
}
