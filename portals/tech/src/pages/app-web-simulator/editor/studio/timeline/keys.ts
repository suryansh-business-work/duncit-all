/** An arrow key moves a tenth of a second; with Shift, a whole one. */
export const STEP_MS = 100;
export const BIG_STEP_MS = 1000;

/** How far an arrow key moves something, or null for any other key. */
export function arrowStep(event: Pick<KeyboardEvent, 'key' | 'shiftKey'>): number | null {
  const size = event.shiftKey ? BIG_STEP_MS : STEP_MS;
  if (event.key === 'ArrowRight') return size;
  return event.key === 'ArrowLeft' ? -size : null;
}
