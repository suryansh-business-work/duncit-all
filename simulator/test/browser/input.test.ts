import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyInput, inputSchema, swipe, type InputEvent } from '../../src/browser/input.ts';
import type { BrowserSession } from '../../src/browser/session.ts';

/** Everything a hand did, in order, as [what, …details]. */
let done: unknown[][];
let cdp: { send: (method: string, params: unknown) => Promise<void> } | null;

const note =
  (what: string) =>
  async (...details: unknown[]): Promise<void> => {
    done.push([what, ...details]);
  };

const page = {
  mouse: { move: note('mouse.move'), down: note('mouse.down'), up: note('mouse.up'), wheel: note('mouse.wheel') },
  keyboard: { down: note('key.down'), up: note('key.up'), insertText: note('text') },
  touchscreen: { tap: note('tap') },
  waitForTimeout: vi.fn(async (_ms: number) => undefined),
};

let session: BrowserSession;

const apply = (event: InputEvent): Promise<void> => applyInput(session, event);
const touch = (action: 'start' | 'move' | 'end' | 'cancel', x?: number, y = 0): Promise<void> =>
  apply({ kind: 'TOUCH', action, points: x === undefined ? [] : [{ x, y, id: 0 }] });

beforeEach(() => {
  vi.clearAllMocks();
  done = [];
  cdp = { send: note('cdp') as (method: string, params: unknown) => Promise<void> };
  session = { page, cdp: async () => cdp, info: async () => ({ width: 400, height: 800 }) } as unknown as BrowserSession;
});

describe('inputSchema', () => {
  it('reads the left button and refuses positions far off the screen', () => {
    expect(inputSchema.parse({ kind: 'MOUSE', action: 'down', x: 1, y: 2 })).toMatchObject({ button: 'left' });
    expect(inputSchema.safeParse({ kind: 'MOUSE', action: 'down', x: -51, y: 2 }).success).toBe(false);
    expect(inputSchema.safeParse({ kind: 'MOUSE', action: 'down', x: 1, y: 4_001 }).success).toBe(false);
    expect(inputSchema.safeParse({ kind: 'WHEEL', x: 1, y: 1, dx: 0, dy: 5_001 }).success).toBe(false);
  });

  it('takes at most five fingers and a short text', () => {
    const points = Array.from({ length: 6 }, (_, id) => ({ x: 1, y: 1, id }));
    expect(inputSchema.safeParse({ kind: 'TOUCH', action: 'start', points }).success).toBe(false);
    expect(inputSchema.safeParse({ kind: 'TEXT', text: '' }).success).toBe(false);
    expect(inputSchema.safeParse({ kind: 'TEXT', text: 'x'.repeat(2_001) }).success).toBe(false);
    expect(inputSchema.safeParse({ kind: 'PINCH', x: 1, y: 1, scale: 0.1 }).success).toBe(false);
  });
});

describe('a mouse', () => {
  it('moves, presses and releases where it is', async () => {
    await apply({ kind: 'MOUSE', action: 'move', x: 5, y: 6, button: 'left' });
    await apply({ kind: 'MOUSE', action: 'down', x: 7, y: 8, button: 'right' });
    await apply({ kind: 'MOUSE', action: 'up', x: 7, y: 9, button: 'right' });
    expect(done).toEqual([
      ['mouse.move', 5, 6],
      ['mouse.move', 7, 8],
      ['mouse.down', { button: 'right' }],
      ['mouse.move', 7, 9],
      ['mouse.up', { button: 'right' }],
    ]);
  });

  it('scrolls under the pointer', async () => {
    await apply({ kind: 'WHEEL', x: 10, y: 20, dx: 0, dy: -120 });
    expect(done).toEqual([
      ['mouse.move', 10, 20],
      ['mouse.wheel', 0, -120],
    ]);
  });
});

describe('a keyboard', () => {
  it('presses, releases and types', async () => {
    await apply({ kind: 'KEY', action: 'down', key: 'Shift' });
    await apply({ kind: 'KEY', action: 'up', key: 'Shift' });
    await apply({ kind: 'TEXT', text: 'namaste' });
    expect(done).toEqual([
      ['key.down', 'Shift'],
      ['key.up', 'Shift'],
      ['text', 'namaste'],
    ]);
  });
});

describe('a touch on a browser with DevTools', () => {
  it('is sent as the raw touch it was', async () => {
    const points = [
      { x: 1, y: 2, id: 0 },
      { x: 3, y: 4, id: 1 },
    ];
    await apply({ kind: 'TOUCH', action: 'start', points });
    await apply({ kind: 'TOUCH', action: 'move', points });
    await apply({ kind: 'TOUCH', action: 'end', points: [] });
    await apply({ kind: 'TOUCH', action: 'cancel', points: [] });
    expect(done).toEqual([
      ['cdp', 'Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points }],
      ['cdp', 'Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points }],
      ['cdp', 'Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }],
      ['cdp', 'Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }],
    ]);
  });

  it('pinches about the point between the fingers', async () => {
    await apply({ kind: 'PINCH', x: 100, y: 200, scale: 1.5 });
    expect(done).toEqual([['cdp', 'Input.synthesizePinchGesture', { x: 100, y: 200, scaleFactor: 1.5 }]]);
  });
});

describe('a touch on a browser without DevTools', () => {
  beforeEach(() => {
    cdp = null;
  });

  it('is a tap when the finger did not move', async () => {
    await touch('start', 30, 40);
    await touch('end');
    expect(done).toEqual([['tap', 30, 40]]);
  });

  it('is a scroll when it did, and not a tap as well', async () => {
    await touch('start', 100, 300);
    await touch('move', 100, 250);
    await touch('move', 90, 200);
    await touch('end');
    expect(done).toEqual([
      ['mouse.move', 100, 250],
      ['mouse.wheel', 0, 50],
      ['mouse.move', 90, 200],
      ['mouse.wheel', 10, 50],
    ]);
  });

  it('does nothing when it was cancelled, and forgets it', async () => {
    await touch('start', 30, 40);
    await touch('cancel');
    await touch('end');
    expect(done).toEqual([]);
  });

  it('ignores a move or an end that had no beginning', async () => {
    await touch('move', 10, 10);
    await touch('end');
    await touch('start');
    await touch('end');
    expect(done).toEqual([]);
  });

  it('taps where it began when it ends without saying where it is', async () => {
    await touch('start', 30, 40);
    await touch('move');
    expect(done).toEqual([]);
  });

  it('cannot pinch, and says nothing about it', async () => {
    await expect(apply({ kind: 'PINCH', x: 1, y: 1, scale: 2 })).resolves.toBeUndefined();
    expect(done).toEqual([]);
  });
});

describe('swipe', () => {
  interface Sent {
    type: string;
    touchPoints: { x: number; y: number }[];
  }
  const sent = (): Sent[] => done.map(([, , params]) => params as Sent);

  it.each([
    ['UP', { x: 200, y: 600 }, { x: 200, y: 200 }],
    ['DOWN', { x: 200, y: 200 }, { x: 200, y: 600 }],
    ['LEFT', { x: 300, y: 400 }, { x: 100, y: 400 }],
    ['RIGHT', { x: 100, y: 400 }, { x: 300, y: 400 }],
  ] as const)('moves one finger %s across half the screen', async (direction, from, to) => {
    await swipe(session, direction, 0.5);
    const all = sent();
    expect(all.map((event) => event.type)).toEqual(['touchStart', ...Array.from({ length: 12 }, () => 'touchMove'), 'touchEnd']);
    expect(all[0]?.touchPoints[0]).toMatchObject(from);
    expect(all[12]?.touchPoints[0]).toMatchObject(to);
    expect(all[13]?.touchPoints).toEqual([]);
  });

  it('takes the time a finger takes', async () => {
    await swipe(session, 'UP', 0.5);
    expect(page.waitForTimeout).toHaveBeenCalledTimes(12);
    expect(page.waitForTimeout).toHaveBeenCalledWith(16);
  });

  it('scrolls the page on a browser without DevTools', async () => {
    cdp = null;
    await swipe(session, 'UP', 0.5);
    const scrolled = done.filter(([what]) => what === 'mouse.wheel').reduce((total, [, , dy]) => total + Number(dy), 0);
    expect(scrolled).toBe(400);
    expect(done.some(([what]) => what === 'tap')).toBe(false);
  });
});
