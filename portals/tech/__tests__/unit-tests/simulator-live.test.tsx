import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { logs } from '@duncit/logs';
import { sockets } from '../mocks/simulator-socket.mock';

vi.mock('socket.io-client', async () => ({ io: (await import('../mocks/simulator-socket.mock')).sockets.io }));

import { clearToken, setToken } from '../../src/lib/session';
import { FramePainter } from '../../src/pages/app-web-simulator/launch/workspace/live/FramePainter';
import { BEAT_MS, InputQueue, MAX_BATCH } from '../../src/pages/app-web-simulator/launch/workspace/live/InputQueue';
import { attachInput } from '../../src/pages/app-web-simulator/launch/workspace/live/attachInput';
import { isMovement, merged, toViewport, type InputEvent } from '../../src/pages/app-web-simulator/launch/workspace/live/input';
import { useHand } from '../../src/pages/app-web-simulator/launch/workspace/live/useHand';
import { useLiveSession } from '../../src/pages/app-web-simulator/launch/workspace/live/useLiveSession';

const urls = vi.hoisted(() => ({ graphqlUrl: 'https://staging.server.duncit.com/graphql' }));
vi.mock('../../src/config/url-configs', () => ({ urlConfigs: urls }));

const VIEWPORT = { width: 400, height: 800 };
const BOX = { left: 10, top: 20, width: 200, height: 400 };
const move = (x: number): InputEvent => ({ kind: 'MOUSE', action: 'move', x, y: 0, button: 'left' });
const down: InputEvent = { kind: 'MOUSE', action: 'down', x: 1, y: 1, button: 'left' };
const up: InputEvent = { ...down, action: 'up' };
const wheel = (dy: number): InputEvent => ({ kind: 'WHEEL', x: 0, y: 0, dx: 0, dy });
const touchMove: InputEvent = { kind: 'TOUCH', action: 'move', points: [] };
const flush = () => act(async () => { await Promise.resolve(); });

beforeEach(() => {
  vi.useFakeTimers();
  setToken('token-1');
  urls.graphqlUrl = 'https://staging.server.duncit.com/graphql';
  sockets.io.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearToken();
});

describe('places on the picture', () => {
  it('become the page’s own pixels, whatever size the picture is drawn at', () => {
    expect(toViewport({ clientX: 110, clientY: 220 }, BOX, VIEWPORT)).toEqual({ x: 200, y: 400 });
    expect(toViewport({ clientX: 10, clientY: 20 }, BOX, VIEWPORT)).toEqual({ x: 0, y: 0 });
  });

  it('stay inside the page when a drag leaves the picture, and are the corner when it has no size', () => {
    expect(toViewport({ clientX: 900, clientY: -50 }, BOX, VIEWPORT)).toEqual({ x: 400, y: 0 });
    expect(toViewport({ clientX: 50, clientY: 50 }, { ...BOX, width: 0, height: 0 }, VIEWPORT)).toEqual({ x: 0, y: 0 });
  });
});

describe('joining events', () => {
  it('keeps only the newest of two movements, and adds two turns of the wheel up to the server’s limit', () => {
    expect(merged(move(1), move(2))).toEqual(move(2));
    expect(merged(touchMove, { ...touchMove, points: [{ x: 1, y: 1, id: 0 }] })).toEqual({ ...touchMove, points: [{ x: 1, y: 1, id: 0 }] });
    expect(merged(wheel(100), wheel(50))).toEqual(wheel(150));
    expect(merged(wheel(4_000), wheel(4_000))).toEqual(wheel(5_000));
  });

  it('never joins a press, a release or different kinds', () => {
    expect(merged(undefined, move(1))).toBeNull();
    expect(merged(down, move(1))).toBeNull();
    expect(merged(move(1), up)).toBeNull();
    expect(merged({ kind: 'TOUCH', action: 'start', points: [] }, touchMove)).toBeNull();
    expect(merged(touchMove, { kind: 'TOUCH', action: 'end', points: [] })).toBeNull();
    expect(merged(wheel(1), move(1))).toBeNull();
  });

  it('knows movement from the rest', () => {
    expect([move(1), wheel(1), touchMove].map(isMovement)).toEqual([true, true, true]);
    const others: InputEvent[] = [down, { kind: 'TOUCH', action: 'start', points: [] }, { kind: 'TEXT', text: 'a' }, { kind: 'KEY', action: 'down', key: 'Enter' }];
    expect(others.map(isMovement)).toEqual([false, false, false, false]);
  });
});

describe('InputQueue', () => {
  it('sends movement once a beat, the newest only', async () => {
    const send = vi.fn().mockResolvedValue('OK');
    const queue = new InputQueue(send, vi.fn());
    [1, 2, 3].forEach((x) => queue.push(move(x)));
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(BEAT_MS);
    expect(send.mock.calls).toEqual([[[move(3)]]]);
  });

  it('sends a press at once with the movement before it, and nothing else until that is answered', async () => {
    let answer: (code: string) => void = () => undefined;
    const send = vi.fn(() => new Promise<string>((resolve) => { answer = resolve; }));
    const codes = vi.fn();
    const queue = new InputQueue(send, codes);
    queue.push(move(1));
    queue.push(down);
    expect(send.mock.calls).toEqual([[[move(1), down]]]);
    queue.push(up);
    queue.push({ kind: 'TEXT', text: 'a' });
    expect(send).toHaveBeenCalledTimes(1);
    answer('OK');
    await vi.advanceTimersByTimeAsync(0);
    expect(send.mock.calls[1]).toEqual([[up, { kind: 'TEXT', text: 'a' }]]);
    expect(codes).toHaveBeenCalledWith('OK');
  });

  it('never sends more in one batch than the server takes', async () => {
    const answers: ((code: string) => void)[] = [];
    const send = vi.fn((_events: InputEvent[]) => new Promise<string>((resolve) => { answers.push(resolve); }));
    const queue = new InputQueue(send, vi.fn());
    for (let index = 0; index < MAX_BATCH + 10; index += 1) queue.push(index % 2 ? up : down);
    answers[0]('OK');
    await vi.advanceTimersByTimeAsync(0);
    expect(send.mock.calls[1][0]).toHaveLength(MAX_BATCH);
    answers[1]('OK');
    await vi.advanceTimersByTimeAsync(0);
    expect(send.mock.calls[2][0]).toHaveLength(9);
  });

  it('forgets what is waiting when the server refuses the hand, and when it is stopped', async () => {
    const send = vi.fn().mockResolvedValue('AI_CONTROL');
    const codes = vi.fn();
    const queue = new InputQueue(send, codes);
    queue.push(down);
    queue.push(up);
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledTimes(1);
    expect(codes).toHaveBeenCalledWith('AI_CONTROL');
    queue.push(move(1));
    queue.stop();
    await vi.advanceTimersByTimeAsync(BEAT_MS * 2);
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('FramePainter', () => {
  const frame = (id: number) => new Uint8Array([id]).buffer;
  const bitmapOf = () => ({ width: 100, height: 200, close: vi.fn() });

  it('draws a frame at its own size and lets it go', async () => {
    const bitmap = bitmapOf();
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));
    const drawImage = vi.fn();
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue({ drawImage } as never);
    const drawn = vi.fn();
    await new FramePainter(() => canvas, drawn).push(frame(1));
    expect([canvas.width, canvas.height]).toEqual([100, 200]);
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0);
    expect(drawn).toHaveBeenCalledTimes(1);
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('skips the frames that arrived while one was being decoded, all but the newest', async () => {
    const decoders: ((value: unknown) => void)[] = [];
    const decode = vi.fn((_blob: Blob) => new Promise((resolve) => { decoders.push(resolve); }));
    vi.stubGlobal('createImageBitmap', decode);
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue(null);
    const painter = new FramePainter(() => canvas, vi.fn());
    const first = painter.push(frame(1));
    painter.push(frame(2));
    painter.push(new Uint8Array([3, 3, 3]).buffer);
    expect(decode).toHaveBeenCalledTimes(1);
    decoders[0](bitmapOf());
    await vi.advanceTimersByTimeAsync(0);
    expect(decode).toHaveBeenCalledTimes(2);
    expect(decode.mock.calls[1][0].size).toBe(3);
    decoders[1](bitmapOf());
    await first;
  });

  it('goes on after a damaged frame, and draws nothing once the picture is gone', async () => {
    const bitmap = bitmapOf();
    const logged = vi.spyOn(logs.portal.tech, 'debug').mockImplementation(() => undefined);
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValueOnce(new Error('not a JPEG')).mockResolvedValue(bitmap));
    const drawn = vi.fn();
    const painter = new FramePainter(() => null, drawn);
    await painter.push(frame(1));
    expect(logged).toHaveBeenCalledWith('SimulatorWorkspace', 'frame', expect.anything());
    await painter.push(frame(2));
    expect(bitmap.close).toHaveBeenCalled();
    expect(drawn).not.toHaveBeenCalled();
  });
});

describe('a hand on the picture', () => {
  const setUp = (touch: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    document.body.append(canvas);
    canvas.setPointerCapture = vi.fn();
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({ ...BOX, right: 210, bottom: 420, x: 10, y: 20, toJSON: () => ({}) });
    const seen: InputEvent[] = [];
    const detach = attachInput(canvas, { viewport: () => VIEWPORT, touch, push: (event) => seen.push(event) });
    const pointer = (type: string, init: Record<string, unknown> = {}) => {
      const event = new MouseEvent(type, { clientX: 110, clientY: 220, cancelable: true, ...init });
      Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
      canvas.dispatchEvent(event);
      return event;
    };
    const key = (type: string, name: string, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent(type, { key: name, cancelable: true, ...init });
      canvas.dispatchEvent(event);
      return event;
    };
    const turn = (init: WheelEventInit) => {
      const event = new WheelEvent('wheel', { clientX: 110, clientY: 220, cancelable: true, ...init });
      canvas.dispatchEvent(event);
      return event;
    };
    return { canvas, seen, detach, pointer, key, turn };
  };

  it('is a mouse on a device without touch, with the button that was pressed', () => {
    const { seen, pointer, canvas } = setUp(false);
    pointer('pointerdown', { button: 2 });
    pointer('pointermove');
    pointer('pointerup', { button: 7 });
    pointer('pointercancel');
    const at = { x: 200, y: 400 };
    expect(seen).toEqual([
      { kind: 'MOUSE', action: 'down', ...at, button: 'right' },
      { kind: 'MOUSE', action: 'move', ...at, button: 'left' },
      { kind: 'MOUSE', action: 'up', ...at, button: 'left' },
      { kind: 'MOUSE', action: 'up', ...at, button: 'left' },
    ]);
    expect(canvas.setPointerCapture).toHaveBeenCalledWith(1);
    expect(document.activeElement).toBe(canvas);
  });

  it('is fingers on a touch device: every one that is down, up to five', () => {
    const { seen, pointer } = setUp(true);
    pointer('pointermove', { pointerId: 9 });
    pointer('pointerdown', { pointerId: 9 });
    pointer('pointerdown', { pointerId: 10, clientX: 60 });
    pointer('pointermove', { pointerId: 10, clientX: 110 });
    pointer('pointerup', { pointerId: 9 });
    pointer('pointercancel', { pointerId: 10 });
    pointer('pointerup', { pointerId: 10 });
    const one = { x: 200, y: 400, id: 0 };
    expect(seen).toEqual([
      { kind: 'TOUCH', action: 'start', points: [one] },
      { kind: 'TOUCH', action: 'start', points: [one, { x: 100, y: 400, id: 1 }] },
      { kind: 'TOUCH', action: 'move', points: [one, { x: 200, y: 400, id: 1 }] },
      { kind: 'TOUCH', action: 'end', points: [{ x: 200, y: 400, id: 1 }] },
      { kind: 'TOUCH', action: 'cancel', points: [] },
    ]);
    seen.length = 0;
    for (let finger = 20; finger < 26; finger += 1) pointer('pointerdown', { pointerId: finger });
    expect(seen).toHaveLength(5);
  });

  it('scrolls with the wheel, in lines or pixels, and keeps the console still', () => {
    const { seen, turn } = setUp(false);
    expect(turn({ deltaX: 3, deltaY: 40 }).defaultPrevented).toBe(true);
    turn({ deltaY: 2, deltaMode: 1 });
    turn({ deltaY: 100, ctrlKey: true });
    const at = { x: 200, y: 400 };
    expect(seen).toEqual([
      { kind: 'WHEEL', ...at, dx: 3, dy: 40 },
      { kind: 'WHEEL', ...at, dx: 0, dy: 32 },
      { kind: 'WHEEL', ...at, dx: 0, dy: 100 },
    ]);
  });

  it('pinches with the wheel and Ctrl on a touch device', () => {
    const { seen, turn } = setUp(true);
    turn({ deltaY: -100, ctrlKey: true });
    turn({ deltaY: 5_000, ctrlKey: true });
    expect(seen).toEqual([
      { kind: 'PINCH', x: 200, y: 400, scale: 2 },
      { kind: 'PINCH', x: 200, y: 400, scale: 0.2 },
    ]);
  });

  it('types letters as text and passes named keys on, but leaves Tab and shortcuts to the person', () => {
    const { seen, key } = setUp(false);
    expect(key('keydown', 'a').defaultPrevented).toBe(true);
    expect(key('keydown', 'Enter').defaultPrevented).toBe(true);
    key('keyup', 'Enter');
    key('keyup', 'a');
    expect(key('keydown', 'Tab').defaultPrevented).toBe(false);
    key('keydown', 'F5');
    key('keydown', 'w', { ctrlKey: true });
    key('keydown', 'w', { metaKey: true });
    key('keydown', 'w', { altKey: true });
    expect(seen).toEqual([
      { kind: 'TEXT', text: 'a' },
      { kind: 'KEY', action: 'down', key: 'Enter' },
      { kind: 'KEY', action: 'up', key: 'Enter' },
    ]);
  });

  it('lets go of a held key when the picture loses focus or is let go of, and then listens no more', () => {
    const { canvas, seen, key, detach } = setUp(false);
    key('keydown', 'ArrowDown');
    canvas.dispatchEvent(new FocusEvent('blur'));
    key('keydown', 'ArrowUp');
    detach();
    key('keydown', 'Enter');
    expect(seen.map((event) => `${(event as { action: string }).action} ${(event as { key: string }).key}`)).toEqual(['down ArrowDown', 'up ArrowDown', 'down ArrowUp', 'up ArrowUp']);
  });

  it('opens no menu of the console’s own', () => {
    const { pointer } = setUp(false);
    expect(pointer('contextmenu').defaultPrevented).toBe(true);
  });
});

describe('useHand', () => {
  const start = (over: Record<string, unknown> = {}) => {
    const canvas = document.createElement('canvas');
    canvas.setPointerCapture = vi.fn();
    const send = vi.fn().mockResolvedValue('OK');
    const first = { canvasRef: { current: canvas as HTMLCanvasElement | null }, viewport: VIEWPORT, touch: false, enabled: true, send, ...over };
    const view = renderHook((props: typeof first) => useHand(props), { initialProps: first });
    return { ...view, canvas, send, first };
  };

  it('presses a key down and up, and types text', async () => {
    const { result, send } = start();
    act(() => result.current.pressKey('Tab'));
    await flush();
    act(() => result.current.typeText('hello'));
    await flush();
    expect(send.mock.calls.flatMap(([events]) => events)).toEqual([
      { kind: 'KEY', action: 'down', key: 'Tab' },
      { kind: 'KEY', action: 'up', key: 'Tab' },
      { kind: 'TEXT', text: 'hello' },
    ]);
  });

  it('says why something was not taken, until something is', async () => {
    const { result, send } = start();
    send.mockResolvedValueOnce('FORBIDDEN');
    act(() => result.current.typeText('a'));
    await flush();
    expect(result.current.refusal).toBe('FORBIDDEN');
    act(() => result.current.typeText('b'));
    await flush();
    expect(result.current.refusal).toBe('');
  });

  it('follows the picture only while the hand may, at the size the page has now', async () => {
    const { canvas, send, rerender, first } = start();
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({ ...BOX, left: 0, top: 0, right: 200, bottom: 400, x: 0, y: 0, toJSON: () => ({}) });
    rerender({ ...first, viewport: { width: 800, height: 400 } });
    const press = () => {
      const event = new MouseEvent('pointerdown', { clientX: 100, clientY: 200, cancelable: true });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      canvas.dispatchEvent(event);
    };
    press();
    await flush();
    expect(send).toHaveBeenLastCalledWith([{ kind: 'MOUSE', action: 'down', x: 400, y: 200, button: 'left' }]);
    rerender({ ...first, enabled: false });
    press();
    await flush();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('waits when there is no picture yet', () => {
    const { result } = start({ canvasRef: { current: null } });
    expect(result.current.refusal).toBe('');
  });
});

describe('useLiveSession', () => {
  const info = { url: 'u', title: 't', width: 400, height: 800, guard_ok: true };
  const start = (over: Record<string, unknown> = {}) => {
    const onFrame = vi.fn();
    const onInfo = vi.fn();
    const view = renderHook((props: { sessionId: string; live: boolean }) => useLiveSession({ ...props, onFrame, onInfo }), { initialProps: { sessionId: 's1', live: true, ...over } });
    return { ...view, onFrame, onInfo, socket: sockets.last };
  };
  const connect = (socket: typeof sockets.last) => act(() => socket.fire('connect'));

  it('connects with the person’s own token and asks to watch', () => {
    const { result, socket } = start();
    expect(sockets.io).toHaveBeenCalledWith('https://staging.server.duncit.com', { path: '/socket.io', auth: { token: 'token-1' }, transports: ['websocket', 'polling'] });
    expect(result.current.connection).toBe('CONNECTING');
    connect(socket);
    expect(socket.sent).toEqual([{ event: 'simulator:watch', payload: { session_id: 's1' } }]);
    expect(result.current.connection).toBe('LIVE');
  });

  it.each([
    ['FORBIDDEN', 'REFUSED'],
    ['SESSION_ENDED', 'STOPPED'],
  ])('reads a refusal to watch with %s as %s', (code, expected) => {
    const { result, socket } = start();
    socket.watchAnswer = { ok: false, code };
    connect(socket);
    expect(result.current.connection).toBe(expected);
  });

  it('hands frames on, keeps the newest events and passes what the browser says of itself', () => {
    const { result, socket, onFrame, onInfo } = start();
    connect(socket);
    const frame = new ArrayBuffer(4);
    act(() => socket.fire('simulator:frame', { session_id: 's1', frame }));
    expect(onFrame).toHaveBeenCalledWith(frame);
    const events = Array.from({ length: 300 }, (_, seq) => ({ seq, at: '', category: 'SESSION', type: 'NAVIGATED', actor: 'HUMAN', data: {} }));
    act(() => socket.fire('simulator:events', { session_id: 's1', events, info }));
    act(() => socket.fire('simulator:events', { session_id: 's1', events: events.map((event) => ({ ...event, seq: event.seq + 300 })), info }));
    expect(onInfo).toHaveBeenCalledWith(info);
    expect(result.current.events).toHaveLength(400);
    expect(result.current.events.at(-1)?.seq).toBe(599);
  });

  it('says when the connection is lost and when the picture ends, and watches again when asked', () => {
    const { result, socket } = start();
    act(() => socket.fire('connect_error'));
    expect(result.current.connection).toBe('OFFLINE');
    connect(socket);
    act(() => socket.fire('disconnect'));
    expect(result.current.connection).toBe('OFFLINE');
    act(() => socket.fire('simulator:ended'));
    expect(result.current.connection).toBe('STOPPED');
    act(() => result.current.watch());
    expect(result.current.connection).toBe('LIVE');
  });

  it('sends a hand’s events and answers with the server’s code, or that no answer came', async () => {
    const { result, socket } = start();
    connect(socket);
    await expect(result.current.send([down])).resolves.toBe('OK');
    expect(socket.sent.at(-1)).toEqual({ event: 'simulator:input', payload: { session_id: 's1', events: [down] } });
    socket.inputAnswer = null;
    await expect(result.current.send([up])).resolves.toBe('TIMEOUT');
  });

  it('stops watching when the page is left, and then sends nothing', async () => {
    const { result, socket, unmount } = start();
    connect(socket);
    unmount();
    expect(socket.sent.at(-1)).toEqual({ event: 'simulator:unwatch', payload: { session_id: 's1' } });
    expect(socket.disconnect).toHaveBeenCalled();
    await expect(result.current.send([down])).resolves.toBe('OFFLINE');
  });

  it('opens nothing for a session that has ended', () => {
    const { result } = start({ live: false });
    expect(sockets.io).not.toHaveBeenCalled();
    act(() => result.current.watch());
    expect(result.current.connection).toBe('CONNECTING');
  });

  it('is offline without a sign-in, and without an address to connect to', () => {
    clearToken();
    expect(start().result.current.connection).toBe('OFFLINE');
    setToken('token-1');
    urls.graphqlUrl = '/graphql';
    expect(start().result.current.connection).toBe('OFFLINE');
    expect(sockets.io).not.toHaveBeenCalled();
  });
});
