import { createClickstreamGate } from '@duncit/user-core';

import { gateWith } from '@/utils/clickstream-fixture';
import { createTouchCapture, normalizedPoint } from '../clickstream/touches';

const VIEW = { width: 400, height: 800 };

/** A capture on a fake clock whose deferred taps run when the spec says. */
function setup(features: string[]) {
  let time = 1_000;
  const timers: (() => void)[] = [];
  const track = jest.fn();
  const onTap = jest.fn();
  const capture = createTouchCapture({
    gate: gateWith(features),
    track,
    window: () => VIEW,
    onTap,
    now: () => time,
    setTimer: (run) => timers.push(run),
  });
  const advance = (ms: number) => {
    time += ms;
  };
  const runTimers = () => timers.splice(0).forEach((run) => run());
  return { capture, track, onTap, advance, runTimers };
}

describe('normalizedPoint', () => {
  it('maps a touch to 0–1 of the window, clamped and rounded', () => {
    expect(normalizedPoint({ pageX: 100, pageY: 200 }, VIEW)).toEqual({ x: 0.25, y: 0.25 });
    expect(normalizedPoint({ pageX: -5, pageY: 900 }, VIEW)).toEqual({ x: 0, y: 1 });
    expect(normalizedPoint({ pageX: 1, pageY: 3 }, { width: 3, height: 7 })).toEqual({
      x: 0.3333,
      y: 0.4286,
    });
    // A zero-size window never divides by zero.
    expect(normalizedPoint({ pageX: 0, pageY: 0 }, { width: 0, height: 0 })).toEqual({
      x: 0,
      y: 0,
    });
  });
});

describe('createTouchCapture', () => {
  it('sends a tap away from any shared control as element_tap at its position, once the press had its chance', () => {
    const { capture, track, onTap, advance, runTimers } = setup(['heatmap_collection']);
    capture.start({ pageX: 200, pageY: 400 });
    advance(80);
    capture.end({ pageX: 201, pageY: 401 });
    expect(onTap).toHaveBeenCalledWith({ x: 0.5, y: 0.5 });
    expect(track).not.toHaveBeenCalled();
    runTimers();
    expect(track).toHaveBeenCalledWith('element_tap', { micro: { x: 0.5, y: 0.5 } });
  });

  it('never sends element_tap for a press a shared control reported, and lends that control the position', () => {
    const { capture, track, advance, runTimers } = setup(['heatmap_collection']);
    capture.start({ pageX: 100, pageY: 200 });
    advance(50);
    expect(capture.pressPoint()).toEqual({ x: 0.25, y: 0.25 });
    capture.end({ pageX: 100, pageY: 200 });
    runTimers();
    expect(track).not.toHaveBeenCalled();
  });

  it('gives a press no position without heatmap collection, or when the touch is stale or missing', () => {
    const off = setup([]);
    expect(off.capture.pressPoint()).toBeNull();
    off.capture.start({ pageX: 10, pageY: 10 });
    expect(off.capture.pressPoint()).toBeNull();
    const stale = setup(['heatmap_collection']);
    stale.capture.start({ pageX: 10, pageY: 10 });
    stale.advance(1_500);
    expect(stale.capture.pressPoint()).toBeNull();
  });

  it('sends no tap while heatmap collection is off', () => {
    const { capture, track, runTimers } = setup([]);
    capture.start({ pageX: 10, pageY: 10 });
    capture.end({ pageX: 10, pageY: 10 });
    runTimers();
    expect(track).not.toHaveBeenCalled();
  });

  it('names long presses, swipes and double taps while the Gesture switch is on', () => {
    const { capture, track, advance } = setup(['gesture', 'heatmap_collection']);
    capture.start({ pageX: 200, pageY: 400 });
    advance(700);
    capture.end({ pageX: 200, pageY: 400 });
    expect(track).toHaveBeenCalledWith('element_long_press', {
      micro: { x: 0.5, y: 0.5 },
      durationMs: 700,
      properties: undefined,
    });
    capture.start({ pageX: 50, pageY: 400 });
    advance(100);
    capture.end({ pageX: 350, pageY: 400 });
    expect(track).toHaveBeenCalledWith(
      'element_swipe',
      expect.objectContaining({ properties: { direction: 'right' } }),
    );
    capture.start({ pageX: 200, pageY: 100 });
    advance(400);
    capture.end({ pageX: 200, pageY: 700 });
    expect(track).toHaveBeenCalledWith(
      'element_drag',
      expect.objectContaining({ properties: { direction: 'down' } }),
    );
    capture.start({ pageX: 40, pageY: 40 });
    capture.end({ pageX: 40, pageY: 40 });
    advance(100);
    capture.start({ pageX: 40, pageY: 40 });
    capture.end({ pageX: 40, pageY: 40 });
    expect(track).toHaveBeenCalledWith(
      'element_double_tap',
      expect.objectContaining({ micro: { x: 0.1, y: 0.05 } }),
    );
  });

  it('keeps gestures other than taps on the device while the Gesture switch is off', () => {
    const { capture, track, advance } = setup(['heatmap_collection']);
    capture.start({ pageX: 50, pageY: 400 });
    advance(100);
    capture.end({ pageX: 350, pageY: 400 });
    expect(track).not.toHaveBeenCalled();
  });

  it('reports a rage click when three presses land on one spot within a second', () => {
    const { capture, track, advance } = setup(['heatmap_collection']);
    for (let press = 0; press < 3; press += 1) {
      capture.start({ pageX: 200, pageY: 400 });
      capture.end({ pageX: 200, pageY: 400 });
      // Far enough apart that no two of them make a double tap.
      advance(320);
    }
    expect(track).toHaveBeenCalledWith('rage_click', { micro: { x: 0.5, y: 0.5 } });
  });

  it('ignores a touch end without a start, and a cancelled touch', () => {
    const { capture, track, onTap, runTimers } = setup(['heatmap_collection']);
    capture.end({ pageX: 10, pageY: 10 });
    capture.start({ pageX: 10, pageY: 10 });
    capture.cancel();
    capture.end({ pageX: 10, pageY: 10 });
    runTimers();
    expect(onTap).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });

  it('defers taps with a real timer by default', () => {
    jest.useFakeTimers();
    const track = jest.fn();
    const gate = createClickstreamGate();
    const capture = createTouchCapture({ gate, track, window: () => VIEW });
    capture.start({ pageX: 10, pageY: 10 });
    capture.end({ pageX: 10, pageY: 10 });
    jest.runAllTimers();
    // No config yet: the heatmap switch reads as off, nothing is sent.
    expect(track).not.toHaveBeenCalled();
    jest.useRealTimers();
  });
});
