import { createClickstreamGate, type ReplayChunk } from '@duncit/user-core';

import { gateWith } from '@/utils/clickstream-fixture';
import { createExposure, visiblePct, type Measurable } from '../clickstream/exposure';
import { createUiStateReplay, screenExcluded } from '../clickstream/replay';

const VIEW = { width: 400, height: 800 };

/** A view that reports a box the spec moves. */
function box(x: number, y: number, w: number, h: number) {
  const node: Measurable & { at: (nx: number, ny: number) => void } = {
    measureInWindow: (callback) => callback(x, y, w, h),
    at: (nx, ny) => {
      x = nx;
      y = ny;
    },
  };
  return node;
}

describe('visiblePct', () => {
  it('measures how much of a box is inside the window', () => {
    expect(visiblePct(0, 0, 100, 100, VIEW)).toBe(100);
    expect(visiblePct(0, 750, 100, 100, VIEW)).toBe(50);
    expect(visiblePct(-50, 0, 100, 100, VIEW)).toBe(50);
    expect(visiblePct(0, 900, 100, 100, VIEW)).toBe(0);
    expect(visiblePct(0, 0, 0, 100, VIEW)).toBe(0);
  });
});

describe('createExposure', () => {
  function setup(screen = 'Home') {
    let current = screen;
    const timers: (() => void)[] = [];
    const track = jest.fn();
    const onLayout = jest.fn();
    const exposure = createExposure({
      track,
      screen: () => current,
      window: () => VIEW,
      onLayout,
      setTimer: (run) => timers.push(run),
    });
    const measure = () => timers.splice(0).forEach((run) => run());
    return { exposure, track, onLayout, measure, goTo: (name: string) => (current = name) };
  }
  const entity = { entity_type: 'pod', entity_id: 'p1', list_position: 0 };

  it('sends presented with the business event when a tracked view mounts, once', () => {
    const { exposure, track } = setup();
    const node = box(0, 0, 100, 100);
    exposure.register('home-nearby-pod-p1', {
      node,
      entity,
      presentedEvent: 'pod_presented',
      viewedEvent: 'pod_viewed',
    });
    exposure.register('home-nearby-pod-p1', { node, entity });
    expect(track).toHaveBeenCalledTimes(2);
    expect(track).toHaveBeenCalledWith('element_presented', {
      element: { id: 'home-nearby-pod-p1', type: 'view' },
      micro: entity,
    });
    expect(track).toHaveBeenCalledWith('pod_presented', {
      element: { id: 'home-nearby-pod-p1' },
      micro: entity,
    });
  });

  it('sends an impression with the box once half is in view, viewed after a second, hidden on leaving', () => {
    jest.useFakeTimers();
    const { exposure, track, onLayout, measure } = setup();
    const node = box(0, 0, 200, 80);
    exposure.register('pod-a', { node, entity, viewedEvent: 'pod_viewed' });
    track.mockClear();
    measure();
    const micro = {
      visibility_pct: 100,
      ...entity,
      component_x: 0,
      component_y: 0,
      component_w: 0.5,
      component_h: 0.1,
    };
    expect(track).toHaveBeenCalledWith('element_impression', {
      element: { id: 'pod-a', type: 'view' },
      micro,
      durationMs: null,
    });
    expect(onLayout).toHaveBeenCalledWith([{ id: 'pod-a', x: 0, y: 0, w: 0.5, h: 0.1 }]);
    jest.advanceTimersByTime(1_000);
    expect(track).toHaveBeenCalledWith(
      'element_viewed',
      expect.objectContaining({ durationMs: 1_000 }),
    );
    expect(track).toHaveBeenCalledWith('pod_viewed', { element: { id: 'pod-a' }, micro: entity });
    node.at(0, 2_000);
    exposure.schedule();
    measure();
    expect(track).toHaveBeenLastCalledWith(
      'element_hidden',
      expect.objectContaining({ element: { id: 'pod-a', type: 'view' } }),
    );
    jest.useRealTimers();
  });

  it('measures once per pass however often layout and scroll ask', () => {
    const { exposure, measure } = setup();
    const node = { measureInWindow: jest.fn() };
    exposure.register('a', { node, entity: {} });
    exposure.schedule();
    exposure.schedule();
    measure();
    expect(node.measureInWindow).toHaveBeenCalledTimes(1);
  });

  it('stops counting a view once its screen is no longer on top, and hides everything on demand', () => {
    const { exposure, track, measure, goTo } = setup();
    exposure.register('a', { node: box(0, 0, 100, 100), entity: {} });
    measure();
    goTo('PodDetails');
    exposure.schedule();
    measure();
    expect(track).toHaveBeenLastCalledWith('element_hidden', expect.anything());
    track.mockClear();
    exposure.hideAll();
    expect(track).not.toHaveBeenCalled();
  });

  it('sends hidden when a view in sight unmounts, and nothing for one never registered', () => {
    const { exposure, track, measure } = setup();
    exposure.register('a', { node: box(0, 0, 100, 100), entity: {} });
    measure();
    exposure.unregister('a');
    expect(track).toHaveBeenLastCalledWith('element_hidden', expect.anything());
    track.mockClear();
    exposure.unregister('a');
    expect(track).not.toHaveBeenCalled();
  });

  it('ignores a measurement that arrives after its view unmounted', () => {
    const { exposure, track, measure } = setup();
    let report: ((x: number, y: number, w: number, h: number) => void) | undefined;
    exposure.register('a', {
      node: { measureInWindow: (callback) => (report = callback) },
      entity: {},
    });
    measure();
    exposure.unregister('a');
    track.mockClear();
    report?.(0, 0, 100, 100);
    expect(track).not.toHaveBeenCalled();
  });

  it('measures on a real timer by default', () => {
    jest.useFakeTimers();
    const exposure = createExposure({ track: jest.fn(), screen: () => 'Home', window: () => VIEW });
    const node = { measureInWindow: jest.fn() };
    exposure.register('a', { node, entity: {} });
    jest.advanceTimersByTime(120);
    expect(node.measureInWindow).toHaveBeenCalled();
    jest.useRealTimers();
  });
});

describe('createUiStateReplay', () => {
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  function setup(features = ['ui_state_delta'], over = {}, session = 's1') {
    let screen = 'Home';
    const chunks: ReplayChunk[] = [];
    const upload = jest.fn(
      async (chunk: ReplayChunk): Promise<{ stored: boolean; reason: string | null }> => {
        chunks.push(chunk);
        return { stored: true, reason: null };
      },
    );
    const replay = createUiStateReplay({
      gate: gateWith(features, over),
      sessionId: () => session,
      screen: () => screen,
      upload,
      now: () => 5_000,
    });
    return { replay, chunks, upload, goTo: (name: string) => (screen = name) };
  }
  const boxes = [{ id: 'pod-a', x: 0, y: 0.1, w: 0.5, h: 0.2 }];

  it('records the boxes when they change and every tap, as UI_STATE chunks', async () => {
    const { replay, chunks } = setup();
    replay.sync();
    expect(replay.isActive()).toBe(true);
    replay.layout(boxes);
    replay.layout(boxes);
    replay.touch({ x: 0.2, y: 0.3 });
    replay.flush();
    await flush();
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      kind: 'UI_STATE',
      session_id: 's1',
      screen: 'Home',
      event_count: 2,
    });
    expect(chunks[0]?.events).toEqual([
      { t: 5_000, screen: 'Home', components: boxes },
      { t: 5_000, screen: 'Home', components: [], touch: { x: 0.2, y: 0.3 } },
    ]);
  });

  it('records nothing while the switch is off, without a session, or out of the replay sample', () => {
    for (const { replay, upload } of [
      setup([]),
      setup(['ui_state_delta'], {}, ''),
      setup(['ui_state_delta'], { replay_sample_rate: 0 }),
    ]) {
      replay.sync();
      replay.layout(boxes);
      replay.touch({ x: 0, y: 0 });
      replay.flush();
      expect(replay.isActive()).toBe(false);
      expect(upload).not.toHaveBeenCalled();
    }
  });

  it('pauses on an excluded screen and sends what it held first', async () => {
    const { replay, chunks, goTo } = setup(['ui_state_delta'], { excluded_screens: ['Checkout*'] });
    replay.sync();
    replay.layout(boxes);
    goTo('CheckoutPayment');
    replay.sync();
    await flush();
    expect(replay.isActive()).toBe(false);
    expect(chunks).toHaveLength(1);
    replay.touch({ x: 0, y: 0 });
    replay.flush();
    await flush();
    expect(chunks).toHaveLength(1);
  });

  it('stops for the session once the server refuses for good', async () => {
    const { replay, upload } = setup();
    upload.mockResolvedValueOnce({ stored: false, reason: 'QUOTA' });
    replay.sync();
    replay.touch({ x: 0, y: 0 });
    replay.flush();
    await flush();
    replay.touch({ x: 1, y: 1 });
    replay.flush();
    await flush();
    expect(upload).toHaveBeenCalledTimes(1);
  });
});

describe('screenExcluded', () => {
  it('excludes every screen before the first config, excluded screens, and screens with all events off', () => {
    expect(screenExcluded(createClickstreamGate(), 'Home')).toBe(true);
    const gate = gateWith([], {
      excluded_screens: ['Login'],
      screen_rules: [{ screen: 'Wallet', all_off: true, events_off: [], record: false }],
    });
    expect(screenExcluded(gate, 'Login')).toBe(true);
    expect(screenExcluded(gate, 'Wallet')).toBe(true);
    expect(screenExcluded(gate, 'Home')).toBe(false);
  });
});
