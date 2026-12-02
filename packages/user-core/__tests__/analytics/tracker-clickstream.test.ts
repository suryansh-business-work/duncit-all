import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClickstreamGate } from '../../src/analytics/clickstream/config';
import { createSessionClock } from '../../src/analytics/session';
import { createProductTracker, type TrackerOptions } from '../../src/analytics/tracker';
import type { ProductEventPayload } from '../../src/analytics/taxonomy';
import { clientConfig } from './clickstream/fixtures';

function setup(overrides: Partial<TrackerOptions> = {}, config = clientConfig()) {
  const clock = Date.parse('2026-10-31T10:00:00.000Z');
  let n = 0;
  const batches: ProductEventPayload[][] = [];
  const gate = createClickstreamGate({ now: () => clock });
  gate.set(config);
  const tracker = createProductTracker({
    platform: 'crm_android',
    appVersion: '1.0.4',
    send: async (batch) => {
      batches.push(batch);
    },
    allowed: () => true,
    now: () => clock,
    newId: () => `id${++n}`,
    gate,
    device: () => ({ viewport_w: 390, viewport_h: 844, orientation: 'portrait', network_type: 'wifi' }),
    ...overrides,
  });
  return { tracker, gate, sent: () => batches.flat(), batches };
}

describe('createProductTracker with the clickstream gate', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('starts a session with session_started, numbers events and stamps the schema, config version and device', async () => {
    const { tracker, sent } = setup();
    tracker.open();
    tracker.screen('Home');
    await tracker.flush();
    expect(sent().map((event) => event.event_name)).toEqual(['session_started', 'app_open', 'screen_view']);
    expect(sent().map((event) => event.sequence)).toEqual([0, 1, 2]);
    expect(sent()[1]).toMatchObject({ schema_version: 1, config_version: 7, viewport_w: 390, orientation: 'portrait', network_type: 'wifi', platform: 'crm_android' });
    expect(tracker.sessionId()).toBe(sent()[0].session_id);
  });

  it('never queues what the switches turn off, on excluded screens, or on excluded components', async () => {
    const { tracker, sent } = setup();
    tracker.screen('Home');
    tracker.track('element_hover');
    tracker.click({ id: 'card-number' });
    tracker.track('scroll_ended');
    tracker.screen('Login');
    tracker.click({ id: 'sign-in' });
    await tracker.flush();
    expect(sent().map((event) => event.event_name)).toEqual(['session_started', 'screen_view']);
    expect(sent()[1].screen_name).toBe('Home');
  });

  it('drops network type while its switch is off, and carries micro fields from the context', async () => {
    const { tracker, sent } = setup({}, clientConfig({ features: ['essential'] }));
    tracker.click({ id: 'book' }, { micro: { x: 0.4, y: 1.25, entity_type: 'pod', entity_id: 'p1' } });
    await tracker.flush();
    const click = sent().find((event) => event.event_name === 'element_click');
    expect(click).toMatchObject({ x: 0.4, y: 1.25, entity_type: 'pod', entity_id: 'p1', element_id: 'book' });
    expect(click).not.toHaveProperty('network_type');
  });

  it('takes the batch size and flush interval from the config', async () => {
    const { tracker, batches } = setup();
    // session_started + 4 events fill the config's batch of 5, which leaves at once.
    for (let index = 0; index < 4; index += 1) tracker.track('scroll_started');
    expect(batches).toHaveLength(1);
    expect(batches[0]).toHaveLength(5);
    await tracker.flush();
    // A lone event waits for the config's 3 s flush interval, not the 10 s default.
    tracker.track('scroll_started');
    await vi.advanceTimersByTimeAsync(2_999);
    expect(batches).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(batches).toHaveLength(2);
    expect(batches[1]).toHaveLength(1);
  });

  it('carries a duration the event closes, never negative', async () => {
    const { tracker, sent } = setup();
    tracker.track('element_hidden', { element: { id: 'pod-1' }, durationMs: 1234.6 });
    tracker.track('screen_load', { durationMs: -5 });
    await tracker.flush();
    expect(sent().find((event) => event.event_name === 'element_hidden')?.duration_ms).toBe(1235);
    expect(sent().find((event) => event.event_name === 'screen_load')?.duration_ms).toBe(0);
  });

  it('works without a device reader, and reports the screen on top', async () => {
    const { tracker, sent } = setup({ device: undefined });
    expect(tracker.sessionId()).toBe('');
    tracker.screen('Leads');
    await tracker.flush();
    expect(tracker.currentScreen()).toBe('Leads');
    expect(sent()[1]).not.toHaveProperty('viewport_w');
  });

  it('does not send session_started when the switches turn it off', async () => {
    const { tracker, sent } = setup({}, clientConfig({ disabled_events: ['session_started'] }));
    tracker.open();
    await tracker.flush();
    expect(sent().map((event) => event.event_name)).toEqual(['app_open']);
  });

  it('restores an offline queue left by a previous run', async () => {
    const left = { event_name: 'app_open', client_event_id: 'old', session_id: 'prev' } as ProductEventPayload;
    const { tracker, sent } = setup({ storage: { load: async () => [left], save: async () => undefined } });
    await tracker.restore();
    await tracker.flush();
    expect(sent()[0].client_event_id).toBe('old');
  });

  it('gives verbose events way first when the queue is full', async () => {
    const { tracker, sent } = setup({}, clientConfig({ max_queue: 3, batch_size: 50 }));
    tracker.open();
    tracker.track('scroll_started');
    tracker.track('item_selected');
    tracker.track('scroll_started');
    await tracker.flush();
    expect(sent().map((event) => event.event_name)).toEqual(['session_started', 'app_open', 'item_selected']);
  });
});

describe('createProductTracker — edges', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('with a gate but no config yet, sends only what production always collected', async () => {
    const batches: ProductEventPayload[][] = [];
    const tracker = createProductTracker({
      platform: 'mweb', appVersion: '1', send: async (batch) => { batches.push(batch); }, allowed: () => true, gate: createClickstreamGate(),
    });
    tracker.open();
    tracker.track('scroll_started');
    await tracker.flush();
    expect(batches.flat().map((event) => event.event_name)).toEqual(['app_open']);
    expect(batches.flat()[0].config_version).toBe(0);
  });

  it('without a gate, keeps the newest events when sends keep failing and the queue is full', async () => {
    const calls: ProductEventPayload[][] = [];
    const send = vi.fn(async (batch: ProductEventPayload[]) => {
      calls.push(batch);
      throw new Error('offline');
    });
    const tracker = createProductTracker({ platform: 'android', appVersion: '1', send, allowed: () => true });
    for (let index = 0; index < 205; index += 1) tracker.track('search_performed', { properties: { n: index } });
    // The first send fails while the rest are still being queued; on its way back the
    // queue is over its 200 cap and the five oldest give way. The retry starts after them.
    await tracker.flush();
    await tracker.flush();
    expect(calls).toHaveLength(2);
    expect(JSON.parse(calls[0][0].properties_json).n).toBe(0);
    const last = calls.at(-1) ?? [];
    expect(JSON.parse(last[0].properties_json).n).toBe(5);
  });
});

describe('createSessionClock.peek', () => {
  it('answers the current session without counting as activity', () => {
    let n = 0;
    const clock = createSessionClock({ newId: () => `s${++n}`, timeoutMs: 1_000 });
    expect(clock.peek()).toBeNull();
    clock.touch(0);
    expect(clock.peek()).toBe('s1');
    expect(clock.touch(2_000).id).toBe('s2');
  });
});
