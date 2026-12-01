import { z } from 'zod';
import type { BrowserSession } from './session.ts';

/**
 * A person's own hand on the live picture: mouse, touch and keyboard, in the
 * page's CSS pixels. Unlike a step, these are real pointer positions — that is
 * what a hand is. What was pressed is logged by the guard, by name; what was
 * typed is not logged at all.
 */

const coordinate = z.number().min(-50).max(4_000);

export const inputSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('MOUSE'), action: z.enum(['move', 'down', 'up']), x: coordinate, y: coordinate, button: z.enum(['left', 'middle', 'right']).default('left') }),
  z.object({ kind: z.literal('WHEEL'), x: coordinate, y: coordinate, dx: z.number().min(-5_000).max(5_000), dy: z.number().min(-5_000).max(5_000) }),
  z.object({ kind: z.literal('TOUCH'), action: z.enum(['start', 'move', 'end', 'cancel']), points: z.array(z.object({ x: coordinate, y: coordinate, id: z.number().int().min(0).max(9) })).max(5) }),
  z.object({ kind: z.literal('PINCH'), x: coordinate, y: coordinate, scale: z.number().min(0.2).max(5) }),
  z.object({ kind: z.literal('KEY'), action: z.enum(['down', 'up']), key: z.string().min(1).max(30) }),
  z.object({ kind: z.literal('TEXT'), text: z.string().min(1).max(2_000) }),
]);

export type InputEvent = z.infer<typeof inputSchema>;

const TOUCH_TYPE = { start: 'touchStart', move: 'touchMove', end: 'touchEnd', cancel: 'touchCancel' } as const;
const SWIPE_STEPS = 12;
const SWIPE_STEP_MS = 16;

type Touch = Extract<InputEvent, { kind: 'TOUCH' }>;

/** Where the last touch began, for the engines that have no raw touch input. */
const touchOrigin = new WeakMap<BrowserSession, { x: number; y: number; moved: boolean }>();

async function touchWithout(session: BrowserSession, event: Touch): Promise<void> {
  const point = event.points[0];
  if (event.action === 'start' && point) {
    touchOrigin.set(session, { x: point.x, y: point.y, moved: false });
    return;
  }
  const origin = touchOrigin.get(session);
  if (!origin) return;
  if (event.action === 'move' && point) {
    await session.page.mouse.move(point.x, point.y);
    await session.page.mouse.wheel(origin.x - point.x, origin.y - point.y);
    touchOrigin.set(session, { x: point.x, y: point.y, moved: true });
    return;
  }
  touchOrigin.delete(session);
  if (event.action === 'end' && !origin.moved) await session.page.touchscreen.tap(origin.x, origin.y);
}

async function touch(session: BrowserSession, event: Touch): Promise<void> {
  const cdp = await session.cdp();
  if (!cdp) {
    await touchWithout(session, event);
    return;
  }
  await cdp.send('Input.dispatchTouchEvent', { type: TOUCH_TYPE[event.action], touchPoints: event.points });
}

async function pinch(session: BrowserSession, event: Extract<InputEvent, { kind: 'PINCH' }>): Promise<void> {
  const cdp = await session.cdp();
  await cdp?.send('Input.synthesizePinchGesture', { x: event.x, y: event.y, scaleFactor: event.scale });
}

async function mouse(session: BrowserSession, event: Extract<InputEvent, { kind: 'MOUSE' }>): Promise<void> {
  const { mouse: pointer } = session.page;
  await pointer.move(event.x, event.y);
  if (event.action === 'down') await pointer.down({ button: event.button });
  if (event.action === 'up') await pointer.up({ button: event.button });
}

async function wheel(session: BrowserSession, event: Extract<InputEvent, { kind: 'WHEEL' }>): Promise<void> {
  await session.page.mouse.move(event.x, event.y);
  await session.page.mouse.wheel(event.dx, event.dy);
}

async function key(session: BrowserSession, event: Extract<InputEvent, { kind: 'KEY' }>): Promise<void> {
  if (event.action === 'down') await session.page.keyboard.down(event.key);
  else await session.page.keyboard.up(event.key);
}

export async function applyInput(session: BrowserSession, event: InputEvent): Promise<void> {
  switch (event.kind) {
    case 'MOUSE':
      return mouse(session, event);
    case 'WHEEL':
      return wheel(session, event);
    case 'TOUCH':
      return touch(session, event);
    case 'PINCH':
      return pinch(session, event);
    case 'KEY':
      return key(session, event);
    default:
      return session.page.keyboard.insertText(event.text);
  }
}

const DIRECTION = { UP: { x: 0, y: -1 }, DOWN: { x: 0, y: 1 }, LEFT: { x: -1, y: 0 }, RIGHT: { x: 1, y: 0 } } as const;

/** One finger across the middle of the screen, `distance` of its size. */
export async function swipe(session: BrowserSession, direction: keyof typeof DIRECTION, distance: number): Promise<void> {
  const { width, height } = await session.info();
  const vector = DIRECTION[direction];
  const at = (progress: number): { x: number; y: number; id: number } => ({
    x: Math.round(width / 2 + vector.x * width * distance * (progress - 0.5)),
    y: Math.round(height / 2 + vector.y * height * distance * (progress - 0.5)),
    id: 0,
  });
  await touch(session, { kind: 'TOUCH', action: 'start', points: [at(0)] });
  for (let step = 1; step <= SWIPE_STEPS; step += 1) {
    await touch(session, { kind: 'TOUCH', action: 'move', points: [at(step / SWIPE_STEPS)] });
    await session.page.waitForTimeout(SWIPE_STEP_MS);
  }
  await touch(session, { kind: 'TOUCH', action: 'end', points: [] });
}
