import type { ProductEventDTO } from '../../../analytics.validator';
import { defaultFeatures } from '../../clickstream.features';
import { DEFAULT_LIMITS, DEFAULT_RECORDING } from '../../config/clickstreamConfig.defaults';
import { resolveClickstreamConfig, type EffectiveConfig } from '../../config/clickstreamConfig.resolve';
import { gateEvents, type GateInput } from '../../ingest/clickstreamGate';

/**
 * The server's copy of the apps' collection decisions: every reason an event
 * is dropped, and the essential events that survive every limit.
 */

const effectiveOf = (over: Partial<EffectiveConfig> = {}, throttle: EffectiveConfig['throttle'] = 'NONE'): EffectiveConfig => ({
  ...resolveClickstreamConfig({
    version: 1,
    environment: 'staging',
    defaults: defaultFeatures('staging'),
    globalFeatures: {},
    killed: false,
    limits: DEFAULT_LIMITS,
    recording: DEFAULT_RECORDING,
    excludedScreens: ['Login', 'Wa*'],
    excludedComponents: ['card_number'],
    rules: [],
    context: { platform: 'android', app_version: '1.0.0', user_id: null, segments: ['anonymous'] },
    now: new Date('2026-12-02T10:00:00Z'),
    throttle,
  }),
  ...over,
});

let counter = 0;
const ev = (over: Partial<ProductEventDTO> = {}): ProductEventDTO => {
  counter += 1;
  return {
    event_name: 'element_tap',
    client_event_id: `c${counter}`,
    session_id: 's1',
    occurred_at: '2026-12-02T09:59:00Z',
    platform: 'android',
    screen_name: 'Home',
    element_id: '',
    ...over,
  } as ProductEventDTO;
};

const gate = (events: ProductEventDTO[], over: Partial<GateInput> = {}) =>
  gateEvents({ events, effective: effectiveOf(), sessionCounts: new Map(), overQuota: false, bytes: 1_000, ...over });

describe('gateEvents — drop reasons', () => {
  it('keeps an ordinary event and counts nothing', () => {
    const event = ev();
    expect(gate([event])).toEqual({ kept: [event], dropped: {} });
  });

  it('drops everything as DISABLED when collection is off, even under a throttle', () => {
    const effective = effectiveOf({ enabled: false, throttle: 'WARNING' });
    expect(gate([ev({ event_name: 'screen_view' }), ev()], { effective })).toEqual({ kept: [], dropped: { DISABLED: 2 } });
  });

  it('calls a disabled event DISABLED when no throttle is on', () => {
    expect(gate([ev()], { effective: effectiveOf({ disabled_events: ['element_tap'] }) }).dropped).toEqual({ DISABLED: 1 });
  });

  it('calls an event THROTTLED only when its switch is on and the throttle level pauses its priority', () => {
    // scroll_started: VERBOSE, its scroll switch on — paused by WARNING.
    // scroll_ended: NORMAL, switch on — still collected under WARNING, paused under CRITICAL.
    const warning = effectiveOf({}, 'WARNING');
    const critical = effectiveOf({}, 'CRITICAL');
    expect(gate([ev({ event_name: 'scroll_started' }), ev({ event_name: 'scroll_ended' })], { effective: warning })).toMatchObject({ dropped: { THROTTLED: 1 } });
    expect(gate([ev({ event_name: 'scroll_ended' })], { effective: critical }).dropped).toEqual({ THROTTLED: 1 });
    expect(gate([ev({ event_name: 'screen_view' })], { effective: critical })).toMatchObject({ dropped: {}, kept: [expect.objectContaining({ event_name: 'screen_view' })] });
  });

  it('keeps calling an event whose own switch is off DISABLED while a throttle is on', () => {
    // element_long_press: VERBOSE, but the gesture switch is off — the switch, not the throttle, stops it.
    expect(gate([ev({ event_name: 'element_long_press' })], { effective: effectiveOf({}, 'WARNING') }).dropped).toEqual({ DISABLED: 1 });
    expect(gate([ev({ event_name: 'element_long_press' })], { effective: effectiveOf({}, 'CRITICAL') }).dropped).toEqual({ DISABLED: 1 });
  });

  it('calls a disabled event DISABLED under a throttle that does not pause its priority', () => {
    // element_tap is NORMAL with its switch on; WARNING pauses only VERBOSE, so a config disable stays DISABLED.
    expect(gate([ev()], { effective: effectiveOf({ disabled_events: ['element_tap'] }, 'WARNING') }).dropped).toEqual({ DISABLED: 1 });
  });

  it('drops events on an excluded screen, including a wildcard, before anything else is weighed', () => {
    const result = gate([ev({ screen_name: 'Login', event_name: 'screen_view' }), ev({ screen_name: 'WaChat' }), ev({ screen_name: '' })]);
    expect(result.dropped).toEqual({ EXCLUDED_SCREEN: 2 });
    expect(result.kept).toHaveLength(1);
  });

  it('follows screen rules: all off, or only some events off', () => {
    const effective = effectiveOf({
      screen_rules: [
        { screen: 'Pods', all_off: true, events_off: [], record: false },
        { screen: 'Explore', all_off: false, events_off: ['element_tap'], record: false },
      ],
    });
    const result = gate([ev({ screen_name: 'Pods', event_name: 'screen_view' }), ev({ screen_name: 'Explore' }), ev({ screen_name: 'Explore', event_name: 'element_click' })], { effective });
    expect(result.dropped).toEqual({ EXCLUDED_SCREEN: 2 });
    expect(result.kept.map((event) => event.event_name)).toEqual(['element_click']);
  });

  it('drops events on an excluded component or one whose rule turns the event off', () => {
    const effective = effectiveOf({
      component_rules: [
        { component: 'banner', all_off: true, events_off: [] },
        { component: 'pay_btn', all_off: false, events_off: ['element_tap'] },
      ],
    });
    const result = gate(
      [ev({ element_id: 'card_number' }), ev({ element_id: 'banner' }), ev({ element_id: 'pay_btn' }), ev({ element_id: 'pay_btn', event_name: 'element_click' })],
      { effective }
    );
    expect(result.dropped).toEqual({ EXCLUDED_COMPONENT: 3 });
    expect(result.kept.map((event) => event.event_name)).toEqual(['element_click']);
  });

  it('samples out non-essential events of a session outside the sample, never essential ones', () => {
    const effective = effectiveOf({ sample_rate: 0 });
    const result = gate([ev(), ev({ event_name: 'scroll_ended' }), ev({ event_name: 'screen_view' }), ev({ event_name: 'app_crash' })], { effective });
    expect(result.dropped).toEqual({ SAMPLED_OUT: 2 });
    expect(result.kept.map((event) => event.event_name)).toEqual(['screen_view', 'app_crash']);
  });

  it('keeps only essential events once the daily quota is spent', () => {
    const result = gate([ev(), ev({ event_name: 'payment_started' })], { overQuota: true });
    expect(result.dropped).toEqual({ QUOTA: 1 });
    expect(result.kept.map((event) => event.event_name)).toEqual(['payment_started']);
  });

  it('refuses non-essential events of a batch over the payload limit, and allows one exactly at it', () => {
    const limit = DEFAULT_LIMITS.max_payload_bytes;
    expect(gate([ev(), ev({ event_name: 'screen_view' })], { bytes: limit + 1 }).dropped).toEqual({ PAYLOAD: 1 });
    expect(gate([ev()], { bytes: limit }).dropped).toEqual({});
  });

  it('puts the first reason first: a disabled event on an excluded screen counts as DISABLED', () => {
    const effective = effectiveOf({ disabled_events: ['element_tap'] });
    expect(gate([ev({ screen_name: 'Login' })], { effective }).dropped).toEqual({ DISABLED: 1 });
  });
});

describe('gateEvents — session cap', () => {
  const capped = effectiveOf({ limits: { ...DEFAULT_LIMITS, max_events_per_session: 50 } });

  it('counts what the session already holds plus the batch so far', () => {
    const result = gate([ev(), ev(), ev()], { effective: capped, sessionCounts: new Map([['s1', 49]]) });
    expect(result.kept).toHaveLength(1);
    expect(result.dropped).toEqual({ SESSION_CAP: 2 });
  });

  it('keeps essential events past the cap, and they count toward it', () => {
    const result = gate([ev({ event_name: 'screen_view' }), ev(), ev(), ev({ event_name: 'session_started' })], {
      effective: capped,
      sessionCounts: new Map([['s1', 48]]),
    });
    expect(result.kept.map((event) => event.event_name)).toEqual(['screen_view', 'element_tap', 'session_started']);
    expect(result.dropped).toEqual({ SESSION_CAP: 1 });
  });

  it('keeps sessions apart', () => {
    const result = gate([ev({ session_id: 's1' }), ev({ session_id: 's2' }), ev({ session_id: 's2' })], {
      effective: capped,
      sessionCounts: new Map([['s1', 50], ['s2', 49]]),
    });
    expect(result.kept.map((event) => event.session_id)).toEqual(['s2']);
    expect(result.dropped).toEqual({ SESSION_CAP: 2 });
  });
});
