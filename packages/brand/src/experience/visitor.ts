import type { Bag } from './bag';
import type { WxDevice } from './types';

export { prefersReducedMotion } from '../reveal';

const TABLET = '(min-width: 768px)';
const DESKTOP = '(min-width: 1024px)';
const FINE_POINTER = '(pointer: fine)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/** The device this page is seen on, by the width of its window. */
export function deviceOf(): WxDevice {
  if (globalThis.matchMedia(DESKTOP).matches) return 'DESKTOP';
  return globalThis.matchMedia(TABLET).matches ? 'TABLET' : 'MOBILE';
}

export const hasFinePointer = (): boolean => globalThis.matchMedia(FINE_POINTER).matches;

/** Calls back when the window crosses a device width or the visitor changes what motion they want. */
export function watchVisitor(bag: Bag, onChange: () => void): void {
  for (const query of [TABLET, DESKTOP, REDUCED_MOTION]) bag.on(globalThis.matchMedia(query), 'change', onChange);
}
