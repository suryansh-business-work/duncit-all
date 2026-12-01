import { PICTURE_KEYS, clamp, toViewport, type InputEvent, type TouchPoint, type Viewport } from './input';

export interface InputTarget {
  /** The page's size now; it changes when the device is turned. */
  viewport: () => Viewport;
  touch: boolean;
  push: (event: InputEvent) => void;
}

const BUTTONS = ['left', 'middle', 'right'] as const;
const FINGERS = [0, 1, 2, 3, 4];
/** A wheel that reports lines rather than pixels. */
const LINE_PX = 16;
/** How far a pinch on a trackpad travels to double the picture. */
const PINCH_PX = 100;

type Place = (event: MouseEvent) => { x: number; y: number };

function mouseHandlers({ push }: InputTarget, at: Place) {
  const mouse = (action: 'move' | 'down' | 'up') => (event: PointerEvent) =>
    push({ kind: 'MOUSE', action, ...at(event), button: BUTTONS[event.button] ?? 'left' });
  return { down: mouse('down'), move: mouse('move'), up: mouse('up'), cancel: mouse('up') };
}

function touchHandlers({ push }: InputTarget, at: Place) {
  const fingers = new Map<number, TouchPoint>();
  const send = (action: 'start' | 'move' | 'end' | 'cancel') => push({ kind: 'TOUCH', action, points: [...fingers.values()] });
  const lift = (action: 'end' | 'cancel') => (event: PointerEvent) => {
    if (fingers.delete(event.pointerId)) send(action);
  };
  return {
    down: (event: PointerEvent) => {
      const id = FINGERS.find((finger) => ![...fingers.values()].some((point) => point.id === finger));
      if (id === undefined) return;
      fingers.set(event.pointerId, { ...at(event), id });
      send('start');
    },
    move: (event: PointerEvent) => {
      const finger = fingers.get(event.pointerId);
      if (!finger) return;
      fingers.set(event.pointerId, { ...at(event), id: finger.id });
      send('move');
    },
    up: lift('end'),
    cancel: lift('cancel'),
  };
}

function wheelHandler({ push, touch }: InputTarget, at: Place) {
  return (event: WheelEvent) => {
    event.preventDefault();
    if (event.ctrlKey && touch) {
      push({ kind: 'PINCH', ...at(event), scale: clamp(2 ** (-event.deltaY / PINCH_PX), 0.2, 5) });
      return;
    }
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : LINE_PX;
    push({ kind: 'WHEEL', ...at(event), dx: clamp(event.deltaX * unit, -5_000, 5_000), dy: clamp(event.deltaY * unit, -5_000, 5_000) });
  };
}

function keyHandlers({ push }: InputTarget) {
  const held = new Set<string>();
  return {
    down: (event: KeyboardEvent) => {
      // A shortcut belongs to the person's own browser.
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (PICTURE_KEYS.has(event.key)) {
        event.preventDefault();
        held.add(event.key);
        push({ kind: 'KEY', action: 'down', key: event.key });
        return;
      }
      if (event.key.length !== 1) return;
      event.preventDefault();
      push({ kind: 'TEXT', text: event.key });
    },
    up: (event: KeyboardEvent) => {
      if (held.delete(event.key)) push({ kind: 'KEY', action: 'up', key: event.key });
    },
    /** A key let go of somewhere else would stay down on the page. */
    release: () => {
      for (const key of held) push({ kind: 'KEY', action: 'up', key });
      held.clear();
    },
  };
}

/** Wires the picture to the session. Returns what undoes it. */
export function attachInput(canvas: HTMLCanvasElement, target: InputTarget): () => void {
  const at: Place = (event) => toViewport(event, canvas.getBoundingClientRect(), target.viewport());
  const pointer = target.touch ? touchHandlers(target, at) : mouseHandlers(target, at);
  const key = keyHandlers(target);
  const stop = new AbortController();
  const { signal } = stop;

  canvas.addEventListener(
    'pointerdown',
    (event) => {
      event.preventDefault();
      canvas.focus();
      // So a drag that leaves the picture still ends on it.
      canvas.setPointerCapture(event.pointerId);
      pointer.down(event);
    },
    { signal },
  );
  canvas.addEventListener('pointermove', pointer.move, { signal });
  canvas.addEventListener('pointerup', pointer.up, { signal });
  canvas.addEventListener('pointercancel', pointer.cancel, { signal });
  canvas.addEventListener('wheel', wheelHandler(target, at), { signal, passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
  canvas.addEventListener('keydown', key.down, { signal });
  canvas.addEventListener('keyup', key.up, { signal });
  canvas.addEventListener('blur', key.release, { signal });

  return () => {
    key.release();
    stop.abort();
  };
}
