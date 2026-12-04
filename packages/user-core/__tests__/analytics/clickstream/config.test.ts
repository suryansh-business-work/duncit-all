import { describe, expect, it, vi } from 'vitest';
import { createClickstreamGate, createConfigRefresher, screenMatches } from '../../../src/analytics/clickstream/config';
import { clientConfig } from './fixtures';

const BEFORE_EXPIRY = Date.parse('2026-10-31T10:30:00.000Z');
const AFTER_EXPIRY = Date.parse('2026-10-31T11:30:00.000Z');

describe('screenMatches', () => {
  it('matches a prefix pattern ending in * and otherwise only the exact name', () => {
    expect(screenMatches('Wa*', 'WaChat')).toBe(true);
    expect(screenMatches('Wa*', 'Wallet')).toBe(true);
    expect(screenMatches('Wa*', 'Home')).toBe(false);
    expect(screenMatches('/login', '/login')).toBe(true);
    expect(screenMatches('/login', '/login/with-otp')).toBe(false);
  });
});

describe('createClickstreamGate', () => {
  it('before any config, lets only what production always collected through', () => {
    const gate = createClickstreamGate();
    expect(gate.current()).toBeNull();
    expect(gate.version()).toBe(0);
    expect(gate.allows('screen_view')).toBe(true);
    expect(gate.allows('element_click')).toBe(true);
    expect(gate.allows('scroll_ended')).toBe(false);
    expect(gate.feature('scroll')).toBe(false);
    expect(gate.mayRecord('Home')).toBe(false);
    expect(gate.inReplaySample('s1')).toBe(false);
  });

  it('applies a config: version, features, disabled events and the off switch', () => {
    const gate = createClickstreamGate({ now: () => BEFORE_EXPIRY });
    gate.set(clientConfig());
    expect(gate.version()).toBe(7);
    expect(gate.feature('scroll')).toBe(true);
    expect(gate.feature('gesture')).toBe(false);
    expect(gate.allows('scroll_started')).toBe(true);
    expect(gate.allows('element_hover')).toBe(false);
    gate.set(clientConfig({ enabled: false }));
    expect(gate.allows('screen_view')).toBe(false);
    expect(gate.feature('scroll')).toBe(false);
  });

  it('never collects on excluded screens or components, or what their rules switch off', () => {
    const gate = createClickstreamGate({ now: () => BEFORE_EXPIRY });
    gate.set(clientConfig());
    expect(gate.allows('element_click', { screen: 'Login' })).toBe(false);
    expect(gate.allows('element_click', { screen: 'WaChat' })).toBe(false);
    expect(gate.allows('element_click', { screen: 'Quiet' })).toBe(false);
    expect(gate.allows('scroll_ended', { screen: 'Home' })).toBe(false);
    expect(gate.allows('element_click', { screen: 'Home' })).toBe(true);
    expect(gate.allows('element_click', { component: 'card-number' })).toBe(false);
    expect(gate.allows('element_impression', { component: 'promo' })).toBe(false);
    expect(gate.allows('element_click', { component: 'promo' })).toBe(true);
    expect(gate.allows('element_click', { component: 'muted' })).toBe(false);
  });

  it('samples sessions, but never the essential events', () => {
    const gate = createClickstreamGate({ now: () => BEFORE_EXPIRY });
    gate.set(clientConfig({ sample_rate: 0 }));
    expect(gate.allows('element_click', { sessionId: 's1' })).toBe(false);
    expect(gate.allows('screen_view', { sessionId: 's1' })).toBe(true);
    expect(gate.allows('element_click')).toBe(true);
  });

  it('fails closed for sensitive features once the config is stale, and keeps the rest', () => {
    let clock = BEFORE_EXPIRY;
    const gate = createClickstreamGate({ now: () => clock });
    gate.set(clientConfig());
    expect(gate.feature('session_replay')).toBe(true);
    clock = AFTER_EXPIRY;
    expect(gate.feature('session_replay')).toBe(false);
    expect(gate.feature('scroll')).toBe(true);
  });

  it('records only on screens a rule names, never on excluded or switched-off ones', () => {
    const gate = createClickstreamGate({ now: () => BEFORE_EXPIRY });
    gate.set(clientConfig());
    expect(gate.mayRecord('Home')).toBe(true);
    expect(gate.mayRecord('Profile')).toBe(false);
    expect(gate.mayRecord('Quiet')).toBe(false);
    gate.set(clientConfig({ excluded_screens: ['Home'] }));
    expect(gate.mayRecord('Home')).toBe(false);
    gate.set(clientConfig({ features: ['essential'] }));
    expect(gate.mayRecord('Home')).toBe(false);
  });

  it('puts a session in the replay sample by its id', () => {
    const gate = createClickstreamGate({ now: () => BEFORE_EXPIRY });
    gate.set(clientConfig({ replay_sample_rate: 0 }));
    expect(gate.inReplaySample('s1')).toBe(false);
    gate.set(clientConfig({ replay_sample_rate: 1 }));
    expect(gate.inReplaySample('s1')).toBe(true);
  });

  it('reads the real clock by default', () => {
    const gate = createClickstreamGate();
    gate.set(clientConfig({ expires_at: new Date(Date.now() + 60_000).toISOString() }));
    expect(gate.feature('session_replay')).toBe(true);
  });
});

describe('createConfigRefresher', () => {
  function timers() {
    const scheduled: { run: () => void; ms: number }[] = [];
    const cleared: unknown[] = [];
    return {
      scheduled,
      cleared,
      setTimer: (run: () => void, ms: number) => {
        scheduled.push({ run, ms });
        return scheduled.length;
      },
      clearTimer: (handle: unknown) => {
        cleared.push(handle);
      },
    };
  }

  it('fetches, sets the gate and schedules the next refresh at refresh_seconds (at least 30 s)', async () => {
    const gate = createClickstreamGate();
    const t = timers();
    const refresher = createConfigRefresher({ gate, load: async () => clientConfig({ refresh_seconds: 10 }), ...t });
    await refresher.refresh();
    expect(gate.version()).toBe(7);
    expect(t.scheduled.at(-1)?.ms).toBe(30_000);
    await refresher.refresh();
    expect(t.cleared).toContain(1);
  });

  it('keeps the last config when a fetch fails and retries with a doubling delay up to 10 minutes', async () => {
    const gate = createClickstreamGate();
    gate.set(clientConfig());
    const t = timers();
    const onError = vi.fn();
    const refresher = createConfigRefresher({ gate, load: async () => Promise.reject(new Error('offline')), onError, ...t });
    await refresher.refresh();
    await refresher.refresh();
    for (let attempt = 0; attempt < 6; attempt += 1) await refresher.refresh();
    expect(gate.version()).toBe(7);
    expect(onError).toHaveBeenCalledTimes(8);
    expect(t.scheduled.map((entry) => entry.ms)).toEqual([30_000, 60_000, 120_000, 240_000, 480_000, 600_000, 600_000, 600_000]);
  });

  it('runs the scheduled refresh when its timer fires, and stops for good', async () => {
    const gate = createClickstreamGate();
    const t = timers();
    const load = vi.fn(async () => clientConfig());
    const refresher = createConfigRefresher({ gate, load, ...t });
    await refresher.refresh();
    t.scheduled[0].run();
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    refresher.stop();
    const count = t.scheduled.length;
    await refresher.refresh();
    expect(t.scheduled.length).toBe(count);
    refresher.stop();
  });

  it('uses real timers by default', async () => {
    vi.useFakeTimers();
    const gate = createClickstreamGate();
    const load = vi.fn(async () => clientConfig());
    const refresher = createConfigRefresher({ gate, load });
    await refresher.refresh();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(load).toHaveBeenCalledTimes(2);
    refresher.stop();
    vi.useRealTimers();
  });
});
