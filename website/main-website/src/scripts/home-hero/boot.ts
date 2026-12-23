/**
 * Upgrades the hero photo to its WebGL ripple. The plain <img> is the page:
 * it is what search engines, screen readers, reduced-motion visitors and
 * browsers without WebGL get, and what stays if three.js fails to load. The
 * canvas fades in over it (`data-gl="live"`) only once the photo is drawn.
 */
import { fireAndForget, logs } from '@duncit/logs';
import { canUseWebGL, pickQuality } from './quality';
import type { RippleOptions } from './ripple';

type RippleModule = { startRipple(options: RippleOptions): Promise<() => void> };

const loadRipple = (): Promise<RippleModule> => import('./ripple');
const noop = (): void => undefined;

export function bootHeroRipple(win: Window, load: () => Promise<RippleModule> = loadRipple): () => void {
  const frame = win.document.querySelector<HTMLElement>('[data-hero-ripple]');
  const canvas = frame?.querySelector('canvas');
  const image = frame?.querySelector('img');
  if (!frame || !canvas || !image) return noop;

  const nav = win.navigator as Navigator & { connection?: { saveData?: boolean } };
  const quality = pickQuality({
    width: win.innerWidth,
    pixelRatio: win.devicePixelRatio,
    reducedMotion: win.matchMedia('(prefers-reduced-motion: reduce)').matches,
    saveData: Boolean(nav.connection?.saveData),
  });
  if (!quality.enabled || !canUseWebGL(win.document)) return noop;

  let stop = noop;
  let cancelled = false;
  const start = async () => {
    try {
      const { startRipple } = await load();
      const stopRipple = await startRipple({ canvas, src: image.currentSrc || image.src, pixelRatio: quality.pixelRatio, win });
      if (cancelled) {
        stopRipple();
        return;
      }
      stop = stopRipple;
      frame.dataset.gl = 'live';
    } catch (error) {
      // The plain photo stays; nothing on the page depends on the effect.
      logs.website.duncit.error('home', 'hero-ripple', { error });
    }
  };
  fireAndForget(start(), logs.website.duncit, 'home', 'hero-ripple');

  return () => {
    cancelled = true;
    stop();
  };
}
