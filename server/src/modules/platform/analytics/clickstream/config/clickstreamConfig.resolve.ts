import { CLICKSTREAM_FEATURES, FEATURE_BY_KEY, PLATFORM_SWITCH, type ClickstreamPlatform } from '../clickstream.features';
import { EVENT_REGISTRY } from '../clickstream.registry';
import type { ClickstreamLimits, ClickstreamRecordingRules, RuleScope } from './clickstreamConfig.model';
import { matchesVersion } from './versionMatch';

/**
 * The effective configuration: what one app, on one platform and version, for
 * one person (or a visitor), actually collects right now. Pure — the service
 * loads the documents, this decides.
 *
 * Inheritance, from weakest to strongest:
 *   environment defaults → global switches → PLATFORM → APP_VERSION → SEGMENT → USER
 * Two rules of the same scope that disagree resolve to OFF: an exclusion beats
 * an enablement. Then, whatever the rules said:
 *   - the emergency kill switch turns everything off;
 *   - the master switch or the platform switch off means nothing is collected;
 *   - privacy exclusions (screens, components) are never collected on, and no
 *     sensitive capture ever happens on a screen not explicitly allowed.
 * Consent is the app's and the server's to check per event; it is never
 * something a rule can switch on.
 */

export interface RuleLike {
  scope: RuleScope;
  match: string;
  platform: string;
  features: Readonly<Record<string, boolean>>;
  sample_rate: number | null;
  enabled: boolean;
  starts_at: Date | null;
  expires_at: Date | null;
}

export interface ResolveContext {
  platform: ClickstreamPlatform;
  app_version: string;
  user_id: string | null;
  segments: readonly string[];
}

export interface ResolveInput {
  version: number;
  environment: string;
  defaults: Readonly<Record<string, boolean>>;
  globalFeatures: Readonly<Record<string, boolean>>;
  killed: boolean;
  limits: ClickstreamLimits;
  recording: ClickstreamRecordingRules;
  excludedScreens: readonly string[];
  excludedComponents: readonly string[];
  rules: readonly RuleLike[];
  context: ResolveContext;
  now: Date;
  /** Resource pressure: WARNING pauses verbose events and capture, CRITICAL keeps only essential events. */
  throttle?: 'NONE' | 'WARNING' | 'CRITICAL';
}

export interface ScreenRule {
  screen: string;
  /** Nothing at all is collected on the screen. */
  all_off: boolean;
  /** Event names not collected on the screen. */
  events_off: string[];
  /** Screen recording may run on the screen (it never runs anywhere else). */
  record: boolean;
}

export interface ComponentRule {
  component: string;
  all_off: boolean;
  events_off: string[];
}

export interface EffectiveConfig {
  version: number;
  environment: string;
  /** False when nothing at all may be collected (kill switch, master or platform off). */
  enabled: boolean;
  killed: boolean;
  throttle: 'NONE' | 'WARNING' | 'CRITICAL';
  features: Record<string, boolean>;
  /** Where each switch's value came from — `default`, `global`, `PLATFORM:android`, `USER:…` — for the preview. */
  sources: Record<string, string>;
  sample_rate: number;
  replay_sample_rate: number;
  disabled_events: string[];
  /** Essential events: never sampled away. */
  unsampled_events: string[];
  excluded_screens: string[];
  excluded_components: string[];
  screen_rules: ScreenRule[];
  component_rules: ComponentRule[];
  limits: ClickstreamLimits;
  recording: ClickstreamRecordingRules;
}

const AUDIENCE_ORDER: readonly RuleScope[] = ['GLOBAL', 'PLATFORM', 'APP_VERSION', 'SEGMENT', 'USER'];
const CAPTURE_FEATURES = ['screen_recording'] as const;
const SESSION_CAPTURE = ['session_replay', 'ui_snapshots', 'ui_state_delta', 'screen_recording'] as const;

/** The priorities a throttle level pauses: capture and verbose first, then everything but essential. */
const PAUSED_PRIORITIES: Readonly<Record<'NONE' | 'WARNING' | 'CRITICAL', readonly string[]>> = {
  NONE: [],
  WARNING: ['VERBOSE'],
  CRITICAL: ['VERBOSE', 'NORMAL'],
};

/** A rule counts when it is switched on and inside its scheduled window. */
export function isRuleLive(rule: RuleLike, now: Date): boolean {
  if (!rule.enabled) return false;
  if (rule.starts_at && rule.starts_at.getTime() > now.getTime()) return false;
  return !(rule.expires_at && rule.expires_at.getTime() <= now.getTime());
}

/**
 * What the live GLOBAL rules (a temporary or scheduled activation) say about
 * one switch, or undefined when none of them names it. OFF wins over ON. The
 * server-side gates (MCP access, exports…) and the console's switch list both
 * read this, so the console never shows a switch the gate reads differently.
 */
export function liveGlobalSetting(rules: readonly RuleLike[], key: string, now: Date): { enabled: boolean; match: string } | undefined {
  const live = rules.filter((rule) => rule.scope === 'GLOBAL' && key in rule.features && isRuleLive(rule, now));
  const [first] = live;
  if (!first) return undefined;
  return { enabled: live.every((rule) => rule.features[key] === true), match: first.match };
}

const platformFits = (rule: RuleLike, platform: string) => !rule.platform || rule.platform === platform;

function audienceMatches(rule: RuleLike, context: ResolveContext): boolean {
  if (!platformFits(rule, context.platform)) return false;
  switch (rule.scope) {
    case 'GLOBAL':
      return true;
    case 'PLATFORM':
      return rule.match === context.platform;
    case 'APP_VERSION':
      return matchesVersion(rule.match, context.app_version);
    case 'SEGMENT':
      return context.segments.includes(rule.match);
    case 'USER':
      return context.user_id !== null && rule.match === context.user_id;
    default:
      return false;
  }
}

/** `Wa*` covers `WaChat`; anything else must match exactly. */
export function screenMatches(pattern: string, screen: string): boolean {
  return pattern.endsWith('*') ? screen.startsWith(pattern.slice(0, -1)) : pattern === screen;
}

/** One scope's matching rules folded together: OFF wins over ON for the same switch. */
function foldScope(rules: readonly RuleLike[]): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const rule of rules) {
    for (const [key, value] of Object.entries(rule.features)) {
      if (!FEATURE_BY_KEY.has(key)) continue;
      out[key] = key in out ? out[key] && value : value;
    }
  }
  return out;
}

function resolveFeatures(input: ResolveInput, live: readonly RuleLike[]) {
  const features: Record<string, boolean> = {};
  const sources: Record<string, string> = {};
  for (const entry of CLICKSTREAM_FEATURES) {
    const global = input.globalFeatures[entry.key];
    features[entry.key] = global ?? input.defaults[entry.key] ?? false;
    sources[entry.key] = global === undefined ? 'default' : 'global';
  }
  let sampleRate = input.limits.sample_rate;
  for (const scope of AUDIENCE_ORDER) {
    const matching = live.filter((rule) => rule.scope === scope && audienceMatches(rule, input.context));
    const folded = foldScope(matching);
    for (const [key, value] of Object.entries(folded)) {
      features[key] = value;
      sources[key] = `${scope}:${matching.find((rule) => key in rule.features)?.match ?? ''}`;
    }
    const rated = matching.filter((rule) => rule.sample_rate !== null);
    if (rated.length > 0) sampleRate = Math.min(...rated.map((rule) => rule.sample_rate ?? 1));
  }
  return { features, sources, sampleRate };
}

function eventsOfFeatures(keys: ReadonlySet<string>): string[] {
  return EVENT_REGISTRY.filter((entry) => keys.has(entry.feature)).map((entry) => entry.name);
}

function disabledEvents(features: Record<string, boolean>, live: readonly RuleLike[], platform: string, throttle: keyof typeof PAUSED_PRIORITIES): string[] {
  const off = new Set(EVENT_REGISTRY.filter((entry) => !features[entry.feature]).map((entry) => entry.name));
  for (const rule of live.filter((r) => r.scope === 'EVENT' && platformFits(r, platform))) {
    const entry = EVENT_REGISTRY.find((registered) => registered.name === rule.match);
    const own = entry ? rule.features[entry.feature] : undefined;
    if (rule.features.master === false || own === false) off.add(rule.match);
    else if (own === true) off.delete(rule.match);
  }
  const paused = PAUSED_PRIORITIES[throttle];
  EVENT_REGISTRY.filter((entry) => paused.includes(entry.priority)).forEach((entry) => off.add(entry.name));
  return [...off].sort();
}

function screenRules(input: ResolveInput, live: readonly RuleLike[]): ScreenRule[] {
  return live
    .filter((rule) => rule.scope === 'SCREEN' && platformFits(rule, input.context.platform))
    .filter((rule) => !input.excludedScreens.some((pattern) => screenMatches(pattern, rule.match)))
    .map((rule) => {
      const offKeys = new Set(Object.entries(rule.features).filter(([, on]) => !on).map(([key]) => key));
      return {
        screen: rule.match,
        all_off: offKeys.has('master'),
        events_off: eventsOfFeatures(offKeys),
        record: CAPTURE_FEATURES.some((key) => rule.features[key] === true),
      };
    });
}

function componentRules(input: ResolveInput, live: readonly RuleLike[]): ComponentRule[] {
  return live
    .filter((rule) => rule.scope === 'COMPONENT' && platformFits(rule, input.context.platform))
    .map((rule) => {
      const offKeys = new Set(Object.entries(rule.features).filter(([, on]) => !on).map(([key]) => key));
      return { component: rule.match, all_off: offKeys.has('master'), events_off: eventsOfFeatures(offKeys) };
    })
    .filter((rule) => rule.all_off || rule.events_off.length > 0);
}

export function resolveClickstreamConfig(input: ResolveInput): EffectiveConfig {
  const live = input.rules.filter((rule) => isRuleLive(rule, input.now));
  const { features, sources, sampleRate } = resolveFeatures(input, live);
  const platformOn = features[PLATFORM_SWITCH[input.context.platform]] === true;
  const enabled = !input.killed && features.master === true && platformOn;
  if (!enabled) for (const key of Object.keys(features)) if (FEATURE_BY_KEY.get(key)?.collection) features[key] = false;
  // The kill switch stops collection and capture; server-side reading (MCP, exports, cleanup) keeps its own switches.
  if (input.killed) for (const key of Object.keys(features)) if (isCapture(key)) features[key] = false;
  const throttle = input.throttle ?? 'NONE';
  if (throttle !== 'NONE') SESSION_CAPTURE.forEach((key) => { features[key] = false; });
  return {
    version: input.version,
    environment: input.environment,
    enabled,
    killed: input.killed,
    throttle,
    features,
    sources,
    sample_rate: clampRate(sampleRate),
    replay_sample_rate: clampRate(input.limits.replay_sample_rate),
    disabled_events: enabled ? disabledEvents(features, live, input.context.platform, throttle) : EVENT_REGISTRY.map((entry) => entry.name),
    unsampled_events: EVENT_REGISTRY.filter((entry) => entry.priority === 'ESSENTIAL').map((entry) => entry.name),
    excluded_screens: [...input.excludedScreens],
    excluded_components: [...input.excludedComponents],
    screen_rules: enabled ? screenRules(input, live) : [],
    component_rules: enabled ? componentRules(input, live) : [],
    limits: input.limits,
    recording: input.recording,
  };
}

function isCapture(key: string): boolean {
  const entry = FEATURE_BY_KEY.get(key);
  return Boolean(entry && (entry.collection || entry.group === 'SESSION' || entry.group === 'PLATFORM'));
}

function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return 0;
  return Math.min(1, Math.max(0, rate));
}
