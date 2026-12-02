import { describe, expect, it, vi } from 'vitest';
import { placeBoxes } from '../../../src/pages/clickstream/heatmaps/component-boxes';
import { canvasHeight, cellStrength, drawHeatmap } from '../../../src/pages/clickstream/heatmaps/heatmap-draw';
import { componentAt, wireExtent } from '../../../src/pages/clickstream/sessions/replay/WireframeStage';

const painter = () => ({ clearRect: vi.fn(), drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: '' as string });

describe('heatmap geometry', () => {
  it('sizes the canvas from the screenshot’s shape, or square cells without one', () => {
    expect(canvasHeight(360, { columns: 12, rows: 20, rows_per_screen: 20 })).toBe(600);
    // A 1080×2400 screenshot covering the first 20 of 40 rows: two screens tall.
    expect(canvasHeight(360, { columns: 12, rows: 40, rows_per_screen: 20 }, { width: 1080, height: 2400 })).toBe(1600);
    expect(canvasHeight(360, { columns: 0, rows: 10, rows_per_screen: 10 })).toBe(0);
  });

  it('reads a cell’s strength against the busiest cell, scaled and capped', () => {
    expect(cellStrength(5, 10, 1)).toBe(0.5);
    expect(cellStrength(5, 10, 4)).toBe(1);
    expect(cellStrength(-5, 10, 1)).toBe(0.5);
    expect(cellStrength(0, 10, 1)).toBe(0);
    expect(cellStrength(3, 0, 1)).toBe(0);
  });

  it('paints the background, then each touched cell where it sits, coloured by strength and sign', () => {
    const ctx = painter();
    const image = {} as CanvasImageSource;
    const colorOf = vi.fn((strength: number, negative: boolean) => `${negative ? 'cool' : 'hot'}:${strength}`);
    drawHeatmap(ctx, { columns: 2, rows: 2, rows_per_screen: 2 }, [{ x: 1, y: 0, count: 4 }, { x: 0, y: 1, count: -2 }, { x: 1, y: 1, count: 0 }], {
      width: 100,
      height: 200,
      intensity: 1,
      colorOf,
      background: image,
      backgroundSize: { width: 50, height: 100 },
    });
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 100, 200);
    expect(ctx.drawImage).toHaveBeenCalledWith(image, 0, 0, 100, 200);
    expect(ctx.fillRect.mock.calls).toEqual([
      [50, 0, 50, 100],
      [0, 100, 50, 100],
    ]);
    expect(colorOf.mock.calls).toEqual([
      [1, false],
      [0.5, true],
    ]);
  });
});

describe('component boxes', () => {
  const box = (id: string, x: number | null, w: number | null, exposure: number, ignored = false) => ({
    component_id: id,
    x,
    y: 0,
    w,
    h: 10,
    impressions: 1,
    clicks: 0,
    exposure_ms: exposure,
    attention: exposure / 2,
    ignored,
  });

  it('scales placed boxes to the canvas and colours them by the chosen metric', () => {
    const placed = placeBoxes([box('a', 0, 50, 100), box('b', 50, 50, 50, true), box('unplaced', null, null, 999)], 'exposure', 200);
    expect(placed.height).toBe(20);
    expect(placed.boxes).toEqual([
      { id: 'a', x: 0, y: 0, w: 100, h: 20, strength: 1 },
      { id: 'b', x: 100, y: 0, w: 100, h: 20, strength: 0.5 },
    ]);
    expect(placeBoxes([box('a', 0, 50, 100), box('b', 50, 50, 50, true)], 'ignored', 200).boxes.map((one) => one.strength)).toEqual([0, 1]);
    expect(placeBoxes([], 'attention', 200)).toEqual({ boxes: [], height: 0 });
  });
});

describe('the wireframe inspector', () => {
  it('measures the device from every frame and finds the top-most component under a point', () => {
    const frames = [
      { t: 0, screen: 'Home', components: [{ id: 'card', x: 0, y: 0, w: 300, h: 200 }] },
      { t: 10, screen: 'Home', components: [{ id: 'button', x: 20, y: 20, w: 50, h: 20 }, { id: 'footer', x: 0, y: 600, w: 320, h: 40 }] },
    ];
    expect(wireExtent(frames)).toEqual({ width: 320, height: 640 });
    expect(wireExtent([])).toEqual({ width: 1, height: 1 });
    const all = [...frames[0].components, ...frames[1].components];
    expect(componentAt(all, 30, 25)?.id).toBe('button');
    expect(componentAt(all, 200, 100)?.id).toBe('card');
    expect(componentAt(all, 310, 300)).toBeNull();
  });
});
