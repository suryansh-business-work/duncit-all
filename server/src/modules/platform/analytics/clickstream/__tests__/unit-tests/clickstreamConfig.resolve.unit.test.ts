import { Types } from 'mongoose';
import { defaultFeatures } from '../../clickstream.features';
import { EVENT_REGISTRY } from '../../clickstream.registry';
import { DEFAULT_LIMITS, DEFAULT_RECORDING } from '../../config/clickstreamConfig.defaults';
import { isRuleLive, liveGlobalSetting, resolveClickstreamConfig, screenMatches, type ResolveInput, type RuleLike } from '../../config/clickstreamConfig.resolve';

/**
 * The effective configuration: inheritance GLOBAL < PLATFORM < APP_VERSION <
 * SEGMENT < USER, OFF winning inside one scope, and the overrides that always
 * win (kill switch, master/platform off, throttle, schedules, exclusions).
 */

const NOW = new Date('2026-12-02T10:00:00Z');
const HOUR = 3_600_000;
const USER = new Types.ObjectId().toHexString();

const rule = (over: Partial<RuleLike>): RuleLike => ({
  scope: 'GLOBAL',
  match: '*',
  platform: '',
  features: {},
  sample_rate: null,
  enabled: true,
  starts_at: null,
  expires_at: null,
  ...over,
});

const input = (over: Partial<ResolveInput> = {}): ResolveInput => ({
  version: 7,
  environment: 'staging',
  defaults: defaultFeatures('staging'),
  globalFeatures: {},
  killed: false,
  limits: DEFAULT_LIMITS,
  recording: DEFAULT_RECORDING,
  excludedScreens: ['Login', 'Wa*'],
  excludedComponents: ['card_number'],
  rules: [],
  context: { platform: 'android', app_version: '1.87.5', user_id: USER, segments: ['signed_in', 'role:USER'] },
  now: NOW,
  ...over,
});

const namesOf = (priority: string) => EVENT_REGISTRY.filter((entry) => entry.priority === priority).map((entry) => entry.name);

describe('resolveClickstreamConfig — defaults and the global level', () => {
  it('starts from the environment defaults, each marked as such', () => {
    const effective = resolveClickstreamConfig(input());
    expect(effective.enabled).toBe(true);
    expect(effective.version).toBe(7);
    expect(effective.features.scroll).toBe(true);
    expect(effective.features.gesture).toBe(false);
    expect(effective.sources.scroll).toBe('default');
    expect(effective.disabled_events).toContain('element_long_press');
    expect(effective.disabled_events).not.toContain('scroll_ended');
  });

  it('lets a saved global switch override the default and says so', () => {
    const effective = resolveClickstreamConfig(input({ globalFeatures: { gesture: true, scroll: false } }));
    expect(effective.features).toMatchObject({ gesture: true, scroll: false });
    expect(effective.sources).toMatchObject({ gesture: 'global', scroll: 'global' });
    expect(effective.disabled_events).toContain('scroll_ended');
    expect(effective.disabled_events).not.toContain('element_long_press');
  });

  it('marks every essential event as never sampled away', () => {
    const effective = resolveClickstreamConfig(input());
    expect(effective.unsampled_events).toEqual(namesOf('ESSENTIAL'));
    expect(effective.unsampled_events).toContain('screen_view');
    expect(effective.unsampled_events).not.toContain('element_tap');
  });
});

describe('resolveClickstreamConfig — inheritance order', () => {
  const layered = [
    rule({ scope: 'GLOBAL', match: '*', features: { scroll: false } }),
    rule({ scope: 'PLATFORM', match: 'android', features: { scroll: true } }),
    rule({ scope: 'APP_VERSION', match: '1.87.*', features: { scroll: false } }),
    rule({ scope: 'SEGMENT', match: 'signed_in', features: { scroll: true } }),
    rule({ scope: 'USER', match: USER, features: { scroll: false } }),
  ];

  it.each([
    [5, false, `USER:${USER}`],
    [4, true, 'SEGMENT:signed_in'],
    [3, false, 'APP_VERSION:1.87.*'],
    [2, true, 'PLATFORM:android'],
    [1, false, 'GLOBAL:*'],
  ])('with the first %i scopes, the strongest decides (%s from %s)', (count, value, source) => {
    const effective = resolveClickstreamConfig(input({ rules: layered.slice(0, count) }));
    expect(effective.features.scroll).toBe(value);
    expect(effective.sources.scroll).toBe(source);
  });

  it('ignores rules whose audience is someone else', () => {
    const effective = resolveClickstreamConfig(
      input({
        rules: [
          rule({ scope: 'PLATFORM', match: 'ios', features: { scroll: false } }),
          rule({ scope: 'APP_VERSION', match: '2.*', features: { scroll: false } }),
          rule({ scope: 'SEGMENT', match: 'staff', features: { scroll: false } }),
          rule({ scope: 'USER', match: new Types.ObjectId().toHexString(), features: { scroll: false } }),
          rule({ scope: 'GLOBAL', match: '*', platform: 'ios', features: { scroll: false } }),
        ],
      })
    );
    expect(effective.features.scroll).toBe(true);
    expect(effective.sources.scroll).toBe('default');
  });

  it('never applies a USER rule to a visitor who has not signed in', () => {
    const effective = resolveClickstreamConfig(
      input({
        context: { platform: 'android', app_version: '1.87.5', user_id: null, segments: ['anonymous'] },
        rules: [rule({ scope: 'USER', match: USER, features: { scroll: false } })],
      })
    );
    expect(effective.features.scroll).toBe(true);
  });

  it('resolves two disagreeing rules of the same scope to OFF, whatever their order', () => {
    const on = rule({ scope: 'SEGMENT', match: 'signed_in', features: { scroll: true } });
    const off = rule({ scope: 'SEGMENT', match: 'role:USER', features: { scroll: false } });
    expect(resolveClickstreamConfig(input({ rules: [on, off] })).features.scroll).toBe(false);
    expect(resolveClickstreamConfig(input({ rules: [off, on] })).features.scroll).toBe(false);
  });

  it('skips a switch the code no longer knows instead of adding it', () => {
    const effective = resolveClickstreamConfig(input({ rules: [rule({ features: { retired_switch: true } })] }));
    expect(effective.features).not.toHaveProperty('retired_switch');
  });

  it('takes the lowest sample rate of a scope, a stronger scope replacing it, clamped to 0–1', () => {
    const rules = [
      rule({ scope: 'GLOBAL', sample_rate: 0.2 }),
      rule({ scope: 'PLATFORM', match: 'android', sample_rate: 0.6 }),
      rule({ scope: 'PLATFORM', match: 'android', sample_rate: 0.4 }),
    ];
    expect(resolveClickstreamConfig(input({ rules })).sample_rate).toBe(0.4);
    expect(resolveClickstreamConfig(input({ rules: rules.slice(0, 1) })).sample_rate).toBe(0.2);
    expect(resolveClickstreamConfig(input({ limits: { ...DEFAULT_LIMITS, sample_rate: 1.5, replay_sample_rate: -1 } }))).toMatchObject({ sample_rate: 1, replay_sample_rate: 0 });
    expect(resolveClickstreamConfig(input({ limits: { ...DEFAULT_LIMITS, sample_rate: Number.NaN } })).sample_rate).toBe(0);
  });
});

describe('resolveClickstreamConfig — what always wins', () => {
  it('kill switch: nothing collected or captured, every event off, server switches kept', () => {
    const effective = resolveClickstreamConfig(
      input({ killed: true, globalFeatures: { mcp_access: true, data_export: true, session_replay: true, simulator_reconstruction: true } })
    );
    expect(effective).toMatchObject({ enabled: false, killed: true, screen_rules: [], component_rules: [] });
    expect(effective.features).toMatchObject({
      click_touch: false, session_replay: false, simulator_reconstruction: false, platform_android: false, master: false,
      mcp_access: true, data_export: true, auto_retention_cleanup: true,
    });
    expect(effective.disabled_events).toEqual(EVENT_REGISTRY.map((entry) => entry.name));
  });

  it('master off: nothing collected, but a server-side session switch is left alone (unlike the kill switch)', () => {
    const effective = resolveClickstreamConfig(input({ globalFeatures: { master: false, simulator_reconstruction: true, mcp_access: true } }));
    expect(effective.enabled).toBe(false);
    expect(effective.killed).toBe(false);
    expect(effective.features).toMatchObject({ click_touch: false, simulator_reconstruction: true, mcp_access: true });
  });

  it('a platform switch off stops only that platform; the native web build follows mWeb', () => {
    const androidOff = { platform_android: false };
    expect(resolveClickstreamConfig(input({ globalFeatures: androidOff })).enabled).toBe(false);
    expect(resolveClickstreamConfig(input({ globalFeatures: androidOff, context: { ...input().context, platform: 'ios' } })).enabled).toBe(true);
    expect(resolveClickstreamConfig(input({ globalFeatures: { platform_mweb: false }, context: { ...input().context, platform: 'web' } })).enabled).toBe(false);
  });

  it('WARNING throttle pauses verbose events and every session capture, but keeps normal events', () => {
    const effective = resolveClickstreamConfig(input({ throttle: 'WARNING', globalFeatures: { session_replay: true, screen_recording: true } }));
    expect(effective.enabled).toBe(true);
    expect(effective.throttle).toBe('WARNING');
    expect(effective.features).toMatchObject({ session_replay: false, screen_recording: false, ui_snapshots: false, ui_state_delta: false });
    for (const name of namesOf('VERBOSE')) expect(effective.disabled_events).toContain(name);
    expect(effective.disabled_events).not.toContain('scroll_ended');
  });

  it('CRITICAL throttle keeps only essential events', () => {
    const effective = resolveClickstreamConfig(input({ throttle: 'CRITICAL' }));
    for (const name of [...namesOf('VERBOSE'), ...namesOf('NORMAL')]) expect(effective.disabled_events).toContain(name);
    for (const name of namesOf('ESSENTIAL')) expect(effective.disabled_events).not.toContain(name);
  });

  it('an EVENT rule cannot bring back an event the throttle paused', () => {
    const effective = resolveClickstreamConfig(
      input({ throttle: 'WARNING', rules: [rule({ scope: 'EVENT', match: 'scroll_started', features: { scroll: true } })] })
    );
    expect(effective.disabled_events).toContain('scroll_started');
  });

  it('ignores a rule not yet started, one that has ended (at its exact end too) and one switched off', () => {
    const rules = [
      rule({ features: { scroll: false }, starts_at: new Date(NOW.getTime() + HOUR) }),
      rule({ features: { scroll: false }, expires_at: NOW }),
      rule({ features: { scroll: false }, enabled: false }),
    ];
    expect(resolveClickstreamConfig(input({ rules })).features.scroll).toBe(true);
    const live = rule({ features: { scroll: false }, starts_at: NOW, expires_at: new Date(NOW.getTime() + HOUR) });
    expect(resolveClickstreamConfig(input({ rules: [live] })).features.scroll).toBe(false);
  });
});

describe('resolveClickstreamConfig — screens, components and events', () => {
  it('turns SCREEN rules into all_off / events_off / record, never for an excluded screen or another platform', () => {
    const effective = resolveClickstreamConfig(
      input({
        rules: [
          rule({ scope: 'SCREEN', match: 'Home', features: { master: false } }),
          rule({ scope: 'SCREEN', match: 'Explore', features: { scroll: false, screen_recording: true } }),
          rule({ scope: 'SCREEN', match: 'Login', features: { screen_recording: true } }),
          rule({ scope: 'SCREEN', match: 'WaChat', features: { screen_recording: true } }),
          rule({ scope: 'SCREEN', match: 'Pods', platform: 'ios', features: { master: false } }),
        ],
      })
    );
    expect(effective.screen_rules).toEqual([
      { screen: 'Home', all_off: true, events_off: [], record: false },
      { screen: 'Explore', all_off: false, events_off: ['scroll_started', 'scroll_ended', 'section_reached'], record: true },
    ]);
  });

  it('keeps only COMPONENT rules that turn something off', () => {
    const effective = resolveClickstreamConfig(
      input({
        rules: [
          rule({ scope: 'COMPONENT', match: 'pay_btn', features: { click_touch: false } }),
          rule({ scope: 'COMPONENT', match: 'banner', features: { master: false } }),
          rule({ scope: 'COMPONENT', match: 'harmless', features: { click_touch: true } }),
        ],
      })
    );
    expect(effective.component_rules.map((entry) => entry.component)).toEqual(['pay_btn', 'banner']);
    expect(effective.component_rules[0].events_off).toEqual(
      EVENT_REGISTRY.filter((entry) => entry.feature === 'click_touch').map((entry) => entry.name)
    );
    expect(effective.component_rules[1]).toEqual({ component: 'banner', all_off: true, events_off: [] });
  });

  it('EVENT rules enable or disable one event by its own switch, or by master', () => {
    const effective = resolveClickstreamConfig(
      input({
        globalFeatures: { scroll: false },
        rules: [
          rule({ scope: 'EVENT', match: 'scroll_started', features: { scroll: true } }),
          rule({ scope: 'EVENT', match: 'screen_exited', features: { navigation: false } }),
          rule({ scope: 'EVENT', match: 'tab_changed', features: { master: false } }),
          rule({ scope: 'EVENT', match: 'custom_thing', features: { master: false } }),
          rule({ scope: 'EVENT', match: 'back_pressed', platform: 'ios', features: { navigation: false } }),
        ],
      })
    );
    expect(effective.disabled_events).not.toContain('scroll_started');
    expect(effective.disabled_events).toContain('scroll_ended');
    expect(effective.disabled_events).toEqual(expect.arrayContaining(['screen_exited', 'tab_changed', 'custom_thing']));
    expect(effective.disabled_events).not.toContain('back_pressed');
    expect([...effective.disabled_events].sort()).toEqual(effective.disabled_events);
  });
});

describe('isRuleLive / screenMatches', () => {
  it('reads a rule live from its start (inclusive) to its end (exclusive)', () => {
    expect(isRuleLive(rule({ starts_at: NOW }), NOW)).toBe(true);
    expect(isRuleLive(rule({ starts_at: new Date(NOW.getTime() + 1) }), NOW)).toBe(false);
    expect(isRuleLive(rule({ expires_at: new Date(NOW.getTime() + 1) }), NOW)).toBe(true);
    expect(isRuleLive(rule({ expires_at: NOW }), NOW)).toBe(false);
  });

  it('matches a trailing * as a prefix and anything else exactly', () => {
    expect(screenMatches('Wa*', 'WaChat')).toBe(true);
    expect(screenMatches('Wa*', 'Wa')).toBe(true);
    expect(screenMatches('Wa*', 'Wallet')).toBe(true);
    expect(screenMatches('Wa*', 'Home')).toBe(false);
    expect(screenMatches('Login', 'LoginHelp')).toBe(false);
    expect(screenMatches('Login', 'Login')).toBe(true);
  });
});

describe('liveGlobalSetting', () => {
  it('says nothing when no live GLOBAL rule names the switch', () => {
    expect(liveGlobalSetting([], 'mcp_access', NOW)).toBeUndefined();
    expect(liveGlobalSetting([rule({ features: { data_export: true } })], 'mcp_access', NOW)).toBeUndefined();
    expect(liveGlobalSetting([rule({ scope: 'PLATFORM', match: 'android', features: { mcp_access: true } })], 'mcp_access', NOW)).toBeUndefined();
    expect(liveGlobalSetting([rule({ enabled: false, features: { mcp_access: true } })], 'mcp_access', NOW)).toBeUndefined();
    expect(liveGlobalSetting([rule({ expires_at: NOW, features: { mcp_access: true } })], 'mcp_access', NOW)).toBeUndefined();
    expect(liveGlobalSetting([rule({ starts_at: new Date(NOW.getTime() + HOUR), features: { mcp_access: true } })], 'mcp_access', NOW)).toBeUndefined();
  });

  it('reads a live temporary activation, naming the rule that sets it', () => {
    expect(liveGlobalSetting([rule({ expires_at: new Date(NOW.getTime() + HOUR), features: { mcp_access: true } })], 'mcp_access', NOW)).toEqual({ enabled: true, match: '*' });
    expect(liveGlobalSetting([rule({ features: { mcp_access: false } })], 'mcp_access', NOW)).toEqual({ enabled: false, match: '*' });
  });

  it('lets OFF win when two live GLOBAL rules disagree', () => {
    const rules = [rule({ features: { mcp_access: true } }), rule({ features: { mcp_access: false } })];
    expect(liveGlobalSetting(rules, 'mcp_access', NOW)?.enabled).toBe(false);
    expect(liveGlobalSetting([...rules].reverse(), 'mcp_access', NOW)?.enabled).toBe(false);
  });
});
