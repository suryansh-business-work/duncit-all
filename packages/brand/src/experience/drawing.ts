import {
  GARLAND_DEFAULT_COLORS,
  OCCASION_SHAPE_PATHS,
  createPaintCache,
  cycleColor,
  isOccasionShape,
  paintOp,
  runOccasionCanvas,
  type OccasionDecoration,
  type OccasionGarlandStyle,
  type OccasionMotion,
} from '@duncit/utils';
import type { Bag } from './bag';
import { CONFETTI_SECONDS, confettiOps, throwConfetti } from './confetti';
import { svg } from './el';
import { safeColor } from './safe';
import type { Disposer, WxValues } from './types';
import { choice, texts } from './values';

/**
 * Everything that is drawn rather than written, on the occasion engine the
 * apps use. Loaded only by a page that has something to draw.
 */

const FESTIVE = GARLAND_DEFAULT_COLORS.STRING_LIGHTS;
const GARLANDS = ['STRING_LIGHTS', 'BUNTING', 'MARIGOLD', 'SPIDER_WEB', 'ICICLES'] as const satisfies readonly OccasionGarlandStyle[];
const MOTIONS = ['FALL', 'RISE', 'DRIFT', 'TWINKLE'] as const satisfies readonly OccasionMotion[];
const INTENSITIES = ['MEDIUM', 'LOW', 'HIGH'] as const;

type Intensity = (typeof INTENSITIES)[number];

const SWARM: Readonly<Record<Intensity, { count: number; speed: number }>> = {
  LOW: { count: 14, speed: 28 },
  MEDIUM: { count: 26, speed: 36 },
  HIGH: { count: 44, speed: 48 },
};

const CONFETTI_PIECES: Readonly<Record<Intensity, number>> = { LOW: 60, MEDIUM: 110, HIGH: 160 };

const SIZE = { min: 12, max: 24 } as const;
const SWARM_OPACITY = 0.8;

const PLAIN: OccasionDecoration = {
  particles: [],
  flyers: [],
  fireworks: { enabled: false, colors: [], bursts_per_minute: 0, sparks: 0, radius: 0 },
  overlays: [],
  garland: { style: 'NONE', colors: [] },
};

const colorsOf = (values: WxValues): string[] => texts(values, 'colors').filter((color) => safeColor(color) !== null);

const festiveColors = (values: WxValues): readonly string[] => {
  const colors = colorsOf(values);
  return colors.length > 0 ? colors : FESTIVE;
};

const intensityOf = (values: WxValues): Intensity => choice(values, 'intensity', INTENSITIES);

/** Small still marks, cycling through the component's shapes and colours. */
export function marks(values: WxValues, count: number): SVGSVGElement[] {
  const shapes = texts(values, 'shapes').filter(isOccasionShape);
  if (shapes.length === 0) return [];
  const colors = festiveColors(values);
  return Array.from({ length: count }, (_, at) =>
    svg('0 0 24 24', { d: OCCASION_SHAPE_PATHS[shapes[at % shapes.length]], fill: cycleColor(colors, at) })
  );
}

/** What hangs under the header: one still picture, laid out again when the window changes. */
export function garland(canvas: HTMLCanvasElement, values: WxValues): Disposer {
  const style = choice(values, 'garland_style', GARLANDS);
  return runOccasionCanvas(canvas, { ...PLAIN, garland: { style, colors: colorsOf(values) } }, { contained: true, still: true });
}

/** Marks that drift over the page: moving from an instant, or still at it. */
export function swarm(canvas: HTMLCanvasElement, values: WxValues, options: { still: boolean; at: number }): Disposer {
  const { count, speed } = SWARM[intensityOf(values)];
  const decoration: OccasionDecoration = {
    ...PLAIN,
    particles: [
      {
        shapes: texts(values, 'shapes'),
        custom_paths: [],
        colors: festiveColors(values),
        motion: choice(values, 'motion', MOTIONS),
        count,
        size_min: SIZE.min,
        size_max: SIZE.max,
        speed,
        opacity: SWARM_OPACITY,
      },
    ],
  };
  return runOccasionCanvas(canvas, decoration, { still: options.still, stillAt: options.at, startAt: options.at });
}

/** Sharper than this costs fill rate for nothing a decoration needs. */
const MAX_DPR = 2;

/** One burst of confetti, and then nothing: the canvas is gone once the last piece has faded. */
export function burst(canvas: HTMLCanvasElement, values: WxValues, bag: Bag): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const width = globalThis.innerWidth;
  const height = globalThis.innerHeight;
  const density = Math.min(globalThis.devicePixelRatio || 1, MAX_DPR);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  context.setTransform(density, 0, 0, density, 0, 0);
  const pieces = throwConfetti(CONFETTI_PIECES[intensityOf(values)], festiveColors(values));
  const cache = createPaintCache();
  const start = globalThis.performance.now();
  let frame = 0;

  const paint = () => {
    const seconds = (globalThis.performance.now() - start) / 1000;
    context.clearRect(0, 0, width, height);
    if (seconds >= CONFETTI_SECONDS) {
      canvas.remove();
      return;
    }
    for (const op of confettiOps(pieces, seconds, width, height)) paintOp(context, op, cache, width);
    frame = globalThis.requestAnimationFrame(paint);
  };

  bag.add(() => globalThis.cancelAnimationFrame(frame));
  paint();
}
