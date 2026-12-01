// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawOf } from '../../src/experience/components';
import { CONFETTI_SECONDS, confettiOps, throwConfetti } from '../../src/experience/confetti';
import { withDrawing } from '../../src/experience/drawing-loader';
import type { WxValues } from '../../src/experience/types';
import { $, $$, closeBrowser, openBrowser, pageNow, settle, stage, visitor, word } from './helpers';

/** A canvas that records what was painted: jsdom paints nothing. */
interface Painted {
  clears: number;
  fills: string[];
  strokes: number;
  scale: number[];
}
let painted: Painted;
let hasContext: boolean;

function fakeContext() {
  const context = {
    fillStyle: '',
    save: () => undefined,
    restore: () => undefined,
    translate: () => undefined,
    rotate: () => undefined,
    scale: () => undefined,
    fill: () => painted.fills.push(context.fillStyle),
    stroke: () => {
      painted.strokes += 1;
    },
    clearRect: () => {
      painted.clears += 1;
    },
    setTransform: (...args: number[]) => {
      painted.scale = args;
    },
  };
  return context;
}

beforeEach(() => {
  openBrowser();
  painted = { clears: 0, fills: [], strokes: 0, scale: [] };
  hasContext = true;
  vi.stubGlobal('Path2D', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => (hasContext ? (fakeContext() as unknown as RenderingContext) : null));
});
afterEach(closeBrowser);

/** Draws a decoration and waits for the engine, which is fetched only now. */
async function draw(type: string, values: WxValues) {
  const made = stage(values, { type, placement: type === 'HEADER_GARLAND' ? 'HEADER' : 'OVERLAY', layer: 'DECORATION' });
  const root = drawOf(made.stage.item)?.(made.stage) ?? null;
  await vi.dynamicImportSettled();
  await settle();
  return { ...made, root };
}

const frames = (count: number) => {
  for (let i = 0; i < count; i += 1) vi.advanceTimersByTime(16);
};

describe('the drawing engine', () => {
  it('is not handed to a component that has gone meanwhile', async () => {
    const { stage: made, bag } = stage({});
    const use = vi.fn();
    bag.dispose();
    await withDrawing(made, use);
    expect(use).not.toHaveBeenCalled();
  });

  it('takes the component off when drawing fails', async () => {
    const { stage: made, fail } = stage({});
    await withDrawing(made, () => {
      throw new Error('no canvas');
    });
    expect(fail).toHaveBeenCalledWith(expect.any(Error));
  });
});

describe('HEADER_GARLAND', () => {
  it('hangs one still picture under the header, in its colours, and lays it out again on resize', async () => {
    const before = pageNow();
    $('[data-wx-anchor="HEADER"]');
    const { root, bag } = await draw('HEADER_GARLAND', { garland_style: 'BUNTING', colors: ['#FF9933', '#138808'] });
    expect(root?.parentElement).toBe($('[data-wx-anchor="HEADER"]'));
    expect(root?.dataset.wxGarland).toBe('BUNTING');
    expect(painted.clears).toBe(1);
    frames(5);
    expect(painted.clears).toBe(1);
    Object.defineProperty($('.wx-garland'), 'clientWidth', { value: 600 });
    globalThis.dispatchEvent(new Event('resize'));
    expect(painted.clears).toBe(2);
    expect(new Set(painted.fills)).toEqual(new Set(['#FF9933', '#138808']));
    bag.dispose();
    expect(pageNow()).toEqual(before);
    globalThis.dispatchEvent(new Event('resize'));
    expect(painted.clears).toBe(3);
  });

  it('is refused on a page without a header to hang it on', () => {
    $('[data-wx-anchor="HEADER"]').remove();
    const { stage: made } = stage({ garland_style: 'BUNTING' }, { type: 'HEADER_GARLAND', placement: 'HEADER' });
    expect(() => drawOf(made.item)?.(made)).toThrow('HEADER');
  });
});

describe('CONFETTI', () => {
  it('bursts once, fades and leaves nothing on the page', async () => {
    const before = pageNow();
    vi.stubGlobal('devicePixelRatio', 3);
    const { bag } = await draw('CONFETTI', { colors: ['#FF0000'], intensity: 'LOW' });
    expect($<HTMLCanvasElement>('.wx-confetti canvas').width).toBe(globalThis.innerWidth * 2);
    expect(painted.scale).toEqual([2, 0, 0, 2, 0, 0]);
    expect(painted.fills).toHaveLength(60);
    expect(new Set(painted.fills)).toEqual(new Set(['#FF0000']));
    frames(3);
    expect(painted.clears).toBeGreaterThan(3);
    vi.advanceTimersByTime(CONFETTI_SECONDS * 1000 + 100);
    expect($$('.wx-confetti canvas')).toHaveLength(0);
    const clears = painted.clears;
    frames(10);
    expect(painted.clears).toBe(clears);
    bag.dispose();
    expect(pageNow()).toEqual(before);
  });

  it('stops at once with its occasion', async () => {
    vi.stubGlobal('devicePixelRatio', 0);
    const { bag } = await draw('CONFETTI', {});
    frames(2);
    expect(painted.scale[0]).toBe(1);
    bag.dispose();
    const clears = painted.clears;
    frames(10);
    expect(painted.clears).toBe(clears);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('draws nothing for a visitor who asked for less motion, nor without a canvas', async () => {
    visitor.reducedMotion = true;
    await draw('CONFETTI', {});
    expect($$('.wx-confetti canvas')).toHaveLength(0);
    visitor.reducedMotion = false;
    hasContext = false;
    const { fail } = await draw('CONFETTI', {});
    frames(3);
    expect(painted.clears).toBe(0);
    expect(fail).not.toHaveBeenCalled();
  });

  it('scatters the same way every time, falls and fades', () => {
    const pieces = throwConfetti(5, ['#FF0000', '#00FF00']);
    expect(throwConfetti(5, ['#FF0000', '#00FF00'])).toEqual(pieces);
    expect(pieces.map((piece) => piece.color)).toEqual(['#FF0000', '#00FF00', '#FF0000', '#00FF00', '#FF0000']);
    const [start, middle, end] = [0, 2, CONFETTI_SECONDS].map((t) => confettiOps(pieces, t, 1000, 800));
    expect([start[0].x, start[0].y, start[0].alpha]).toEqual([500, 280, 1]);
    expect(middle[0].y - start[0].y).not.toBe(0);
    expect(end.every((op) => op.alpha === 0)).toBe(true);
  });
});

describe('FLOATING_ELEMENTS', () => {
  const SNOW: WxValues = { shapes: ['SNOWFLAKE'], colors: ['#E1F5FE'], motion: 'DRIFT', intensity: 'HIGH' };
  const pause = () => $('.wx-pause');

  it('drifts over the page without ever taking a press, and can be paused and resumed', async () => {
    const before = pageNow();
    const { root, bag, interact } = await draw('FLOATING_ELEMENTS', SNOW);
    expect([root?.getAttribute('aria-hidden'), root?.classList.contains('wx-decor')]).toEqual(['true', true]);
    frames(5);
    const moving = painted.clears;
    expect(moving).toBeGreaterThan(4);
    expect(new Set(painted.fills)).toEqual(new Set(['#E1F5FE']));

    expect(pause().getAttribute('aria-label')).toBe(word('pauseMotion'));
    pause().click();
    expect(pause().getAttribute('aria-label')).toBe(word('playMotion'));
    const stopped = painted.clears;
    frames(10);
    expect(painted.clears).toBe(stopped);
    pause().click();
    frames(5);
    expect(painted.clears).toBeGreaterThan(stopped + 3);
    expect(interact).toHaveBeenCalledTimes(2);

    bag.dispose();
    const after = painted.clears;
    frames(10);
    expect(painted.clears).toBe(after);
    expect(pageNow()).toEqual(before);
  });

  it('is one still picture with nothing to pause for a visitor who asked for less motion', async () => {
    visitor.reducedMotion = true;
    await draw('FLOATING_ELEMENTS', { shapes: ['HEART'] });
    const still = painted.clears;
    frames(10);
    expect(still).toBeGreaterThan(0);
    expect(painted.clears).toBe(still);
    expect($$('.wx-pause')).toHaveLength(0);
  });

  it('never appears when its occasion ends while the engine is still on its way', async () => {
    const made = stage(SNOW, { type: 'FLOATING_ELEMENTS', placement: 'OVERLAY', layer: 'DECORATION' });
    drawOf(made.stage.item)?.(made.stage);
    made.bag.dispose();
    await vi.dynamicImportSettled();
    await settle();
    expect(painted.clears).toBe(0);
    expect($$('.wx-pause, .wx-sky')).toHaveLength(0);
  });
});
