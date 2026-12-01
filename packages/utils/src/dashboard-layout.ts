/**
 * A saved dashboard arrangement: where each widget sits on the twelve-column
 * grid. Shared by the portals' dashboards (@duncit/dashboard), which lay it out
 * on the grid, and the Duncit CRM app, which shows the same widgets one under
 * another in the order the grid reads — one arrangement for both.
 */

/** A slot on the grid, in column / row units. */
export interface DashboardSlot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A slot plus the widget in it — the shape that is stored. */
export interface DashboardLayoutSlot extends DashboardSlot {
  id: string;
}

const COLUMNS = 12;

const clampInt = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.min(Math.max(Math.round(value), min), max) : min;

/** Force a slot inside the grid: at least one cell, never past the last column. */
export function normaliseDashboardSlot(slot: DashboardSlot): DashboardSlot {
  const w = clampInt(slot.w, 1, COLUMNS);
  return {
    w,
    h: Math.max(1, clampInt(slot.h, 1, Number.MAX_SAFE_INTEGER)),
    x: clampInt(slot.x, 0, COLUMNS - w),
    y: Math.max(0, clampInt(slot.y, 0, Number.MAX_SAFE_INTEGER)),
  };
}

/** Top to bottom, then left to right — the order a sighted reader meets the widgets. */
export const compareDashboardSlots = (a: DashboardSlot, b: DashboardSlot): number => a.y - b.y || a.x - b.x;

/**
 * The layout shown: the saved slots where they still apply, the defaults
 * everywhere else. A widget the build no longer defines is dropped; one shipped
 * since the save is added below the saved ones, so it never lands on top of a
 * widget the person moved there.
 */
export function resolveDashboardLayout(
  defaults: readonly DashboardLayoutSlot[],
  saved: readonly DashboardLayoutSlot[] | null | undefined,
): DashboardLayoutSlot[] {
  if (!saved?.length) return defaults.map((item) => ({ id: item.id, ...normaliseDashboardSlot(item) }));
  const savedById = new Map(saved.map((item) => [item.id, item]));
  const placed: DashboardLayoutSlot[] = [];
  const missing: DashboardLayoutSlot[] = [];
  for (const item of defaults) {
    const stored = savedById.get(item.id);
    if (stored) placed.push({ id: item.id, ...normaliseDashboardSlot(stored) });
    else missing.push(item);
  }
  let nextRow = placed.reduce((lowest, item) => Math.max(lowest, item.y + item.h), 0);
  for (const item of missing) {
    const size = normaliseDashboardSlot(item);
    placed.push({ id: item.id, x: size.x, y: nextRow, w: size.w, h: size.h });
    nextRow += size.h;
  }
  return placed;
}

/** The widget trades places with its neighbour in reading order, each keeping its own size. */
export function swapDashboardSlots(
  items: readonly DashboardLayoutSlot[],
  id: string,
  step: 1 | -1,
): DashboardLayoutSlot[] {
  const ordered = [...items].sort(compareDashboardSlots);
  const index = ordered.findIndex((item) => item.id === id);
  const target = ordered[index];
  const neighbour = ordered[index + step];
  if (!target || !neighbour) return [...items];
  const moveTo = (item: DashboardLayoutSlot, to: DashboardLayoutSlot): DashboardLayoutSlot => ({
    id: item.id,
    ...normaliseDashboardSlot({ x: to.x, y: to.y, w: item.w, h: item.h }),
  });
  return items.map((item) => {
    if (item.id === target.id) return moveTo(item, neighbour);
    if (item.id === neighbour.id) return moveTo(item, target);
    return item;
  });
}
