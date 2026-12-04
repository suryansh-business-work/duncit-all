import type { HeatmapKind } from './clickstreamHeatmap.model';

/**
 * The heatmap grid, shared by the rollup job and the on-the-fly reads so both
 * draw the same squares. Pure.
 *
 * Columns: 40 across the viewport (`x` is 0–1). Rows: squares of the same size
 * down the page, `y` being in viewport heights — 80 rows per screen in
 * portrait (a phone is about twice as tall as wide), 22 in landscape. A long
 * page simply has more rows, capped at 10 screens.
 */

export const GRID_COLUMNS = 40;
const ROWS_PER_SCREEN = { portrait: 80, landscape: 22 } as const;
export const MAX_SCREENS = 10;

/** Which events draw which heatmap. */
export const KIND_EVENTS: Readonly<Record<HeatmapKind, readonly string[]>> = {
  TAP: ['element_click', 'element_tap'],
  RAGE: ['rage_click', 'repeated_click'],
  DEAD: ['dead_click'],
  GESTURE: ['element_double_tap', 'element_long_press', 'element_swipe', 'element_drag', 'element_pinch', 'element_zoom'],
  ERROR: ['render_error', 'network_failure', 'validation_failed', 'navigation_failed'],
};

export const HEATMAP_EVENTS: readonly string[] = Object.values(KIND_EVENTS).flat();

export function kindOf(eventName: string): HeatmapKind | null {
  for (const [kind, names] of Object.entries(KIND_EVENTS) as [HeatmapKind, readonly string[]][]) if (names.includes(eventName)) return kind;
  return null;
}

/** phone under 600 px wide, tablet under 1024, desktop beyond; unknown when the app did not say. */
export function deviceClass(viewportWidth: number | null | undefined): string {
  if (!viewportWidth) return 'unknown';
  if (viewportWidth < 600) return 'phone';
  if (viewportWidth < 1024) return 'tablet';
  return 'desktop';
}

/** The layout an event belongs to: the screen's own layout version, the device class and the orientation. */
export function layoutKey(micro: { layout_version?: unknown; viewport_w?: unknown; orientation?: unknown } | null | undefined): string {
  const version = typeof micro?.layout_version === 'string' && micro.layout_version ? micro.layout_version : 'v1';
  const width = typeof micro?.viewport_w === 'number' ? micro.viewport_w : null;
  const orientation = micro?.orientation === 'landscape' ? 'landscape' : 'portrait';
  return `${version}|${deviceClass(width)}|${orientation}`;
}

/** Rows per viewport height for a layout key. */
export function rowsPerScreen(key: string): number {
  return key.endsWith('|landscape') ? ROWS_PER_SCREEN.landscape : ROWS_PER_SCREEN.portrait;
}

/** The square a normalized point falls in; null for a point outside the grid. */
export function binOf(x: unknown, y: unknown, perScreen: number): { bx: number; by: number } | null {
  if (typeof x !== 'number' || typeof y !== 'number' || x < 0 || x > 1 || y < 0 || y > MAX_SCREENS) return null;
  return { bx: Math.min(GRID_COLUMNS - 1, Math.floor(x * GRID_COLUMNS)), by: Math.min(perScreen * MAX_SCREENS - 1, Math.floor(y * perScreen)) };
}

const perScreenExpr = { $cond: [{ $eq: ['$micro.orientation', 'landscape'] }, ROWS_PER_SCREEN.landscape, ROWS_PER_SCREEN.portrait] };

/** The same squares as Mongo expressions (rows per screen follow each event's orientation, as rowsPerScreen does). */
export const binExpressions = {
  bx: { $min: [GRID_COLUMNS - 1, { $floor: { $multiply: ['$micro.x', GRID_COLUMNS] } }] },
  by: { $min: [{ $subtract: [{ $multiply: [perScreenExpr, MAX_SCREENS] }, 1] }, { $floor: { $multiply: ['$micro.y', perScreenExpr] } }] },
};

/** Only events whose point lies on the grid. */
export const onGridMatch = { 'micro.x': { $gte: 0, $lte: 1 }, 'micro.y': { $gte: 0, $lte: MAX_SCREENS } };

/** The Mongo expression for an event's layout key — the same rule as layoutKey(). */
export const layoutKeyExpr = {
  $concat: [
    { $ifNull: ['$micro.layout_version', 'v1'] },
    '|',
    {
      $switch: {
        branches: [
          { case: { $not: [{ $gt: ['$micro.viewport_w', 0] }] }, then: 'unknown' },
          { case: { $lt: ['$micro.viewport_w', 600] }, then: 'phone' },
          { case: { $lt: ['$micro.viewport_w', 1024] }, then: 'tablet' },
        ],
        default: 'desktop',
      },
    },
    '|',
    { $cond: [{ $eq: ['$micro.orientation', 'landscape'] }, 'landscape', 'portrait'] },
  ],
};
