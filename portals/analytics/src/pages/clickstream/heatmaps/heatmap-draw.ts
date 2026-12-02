/**
 * Drawing a heatmap grid onto a 2D canvas — plain functions over the context,
 * so the geometry and the colouring are tested without a browser.
 */

export interface GridCell {
  x: number;
  y: number;
  count: number;
}

export interface GridShape {
  columns: number;
  rows: number;
  rows_per_screen: number;
}

export interface BackgroundSize {
  width: number;
  height: number;
}

/** The canvas height for a width: the reference screenshot's shape when there is one, square cells otherwise. */
export function canvasHeight(width: number, grid: GridShape, background?: BackgroundSize | null): number {
  if (grid.columns <= 0 || grid.rows <= 0) return 0;
  if (background && background.width > 0 && grid.rows_per_screen > 0) {
    const screen = (width * background.height) / background.width;
    return Math.round(screen * (grid.rows / grid.rows_per_screen));
  }
  return Math.round((width / grid.columns) * grid.rows);
}

/** How strong a cell reads, 0 to 1: its share of the busiest cell, scaled by the intensity slider. */
export function cellStrength(count: number, max: number, intensity: number): number {
  if (max <= 0 || count === 0) return 0;
  return Math.min(1, (Math.abs(count) / max) * intensity);
}

export interface DrawOptions {
  width: number;
  height: number;
  intensity: number;
  /** The colour of a cell at a strength (and its sign, for a difference). */
  colorOf: (strength: number, negative: boolean) => string;
  background?: CanvasImageSource | null;
  backgroundSize?: BackgroundSize | null;
}

type Painter = Pick<CanvasRenderingContext2D, 'clearRect' | 'drawImage' | 'fillRect'> & { fillStyle: CanvasRenderingContext2D['fillStyle'] };

/** Paints the background (scaled to the width) and every cell over it. */
export function drawHeatmap(ctx: Painter, grid: GridShape, cells: readonly GridCell[], options: DrawOptions): void {
  const { width, height, intensity, colorOf, background, backgroundSize } = options;
  ctx.clearRect(0, 0, width, height);
  if (background && backgroundSize && backgroundSize.width > 0) {
    ctx.drawImage(background, 0, 0, width, (width * backgroundSize.height) / backgroundSize.width);
  }
  if (grid.columns <= 0 || grid.rows <= 0) return;
  const cellW = width / grid.columns;
  const cellH = height / grid.rows;
  const max = cells.reduce((top, cell) => Math.max(top, Math.abs(cell.count)), 0);
  for (const cell of cells) {
    const strength = cellStrength(cell.count, max, intensity);
    if (strength === 0) continue;
    ctx.fillStyle = colorOf(strength, cell.count < 0);
    ctx.fillRect(cell.x * cellW, cell.y * cellH, cellW, cellH);
  }
}
