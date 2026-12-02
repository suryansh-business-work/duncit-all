import { LEGACY_EVENTS } from './events';
import { inSample } from './sampling';

/**
 * The runtime config an app collects under (the server's
 * `clickstreamClientConfig` answer), and the gate every event passes through
 * on the device — so a switch turned off stops the event at the source, not
 * only on the server.
 *
 * Before the first config arrives, only what production always collected is
 * sent (screen views, clicks, search, lifecycle). After the config expires
 * without a refresh, it keeps applying — except its sensitive features (replay,
 * snapshots, recording), which read as off until a fresh one arrives.
 */

export interface ClickstreamScreenRule {
  screen: string;
  all_off: boolean;
  events_off: readonly string[];
  record: boolean;
}

export interface ClickstreamComponentRule {
  component: string;
  all_off: boolean;
  events_off: readonly string[];
}

export interface ClickstreamClientConfig {
  version: number;
  enabled: boolean;
  features: readonly string[];
  sensitive_features: readonly string[];
  disabled_events: readonly string[];
  unsampled_events: readonly string[];
  excluded_screens: readonly string[];
  excluded_components: readonly string[];
  screen_rules: readonly ClickstreamScreenRule[];
  component_rules: readonly ClickstreamComponentRule[];
  sample_rate: number;
  replay_sample_rate: number;
  batch_size: number;
  flush_interval_ms: number;
  max_queue: number;
  max_events_per_session: number;
  max_payload_bytes: number;
  slow_api_ms: number;
  refresh_seconds: number;
  expires_at: string;
  recording: {
    fps: number;
    resolution_scale: number;
    max_duration_seconds: number;
    max_bytes: number;
    upload_max_bytes: number;
    wifi_only: boolean;
    min_battery_pct: number;
    error_triggered: boolean;
  };
}

export interface GateContext {
  screen?: string;
  component?: string;
  sessionId?: string;
}

export interface ClickstreamGate {
  set(config: ClickstreamClientConfig): void;
  current(): ClickstreamClientConfig | null;
  /** The config version events are collected under; 0 before the first config. */
  version(): number;
  feature(key: string): boolean;
  allows(name: string, context?: GateContext): boolean;
  /** Screen recording may run on this screen (a rule names it; never by default). */
  mayRecord(screen: string): boolean;
  inReplaySample(sessionId: string): boolean;
}

/** `Wa*` covers every screen starting with `Wa`; anything else must match exactly — the server's rule. */
export function screenMatches(pattern: string, screen: string): boolean {
  return pattern.endsWith('*') ? screen.startsWith(pattern.slice(0, -1)) : pattern === screen;
}

function blockedOnScreen(config: ClickstreamClientConfig, name: string, screen: string): boolean {
  if (config.excluded_screens.some((pattern) => screenMatches(pattern, screen))) return true;
  return config.screen_rules.some((rule) => screenMatches(rule.screen, screen) && (rule.all_off || rule.events_off.includes(name)));
}

function blockedOnComponent(config: ClickstreamClientConfig, name: string, component: string): boolean {
  if (config.excluded_components.includes(component)) return true;
  return config.component_rules.some((rule) => rule.component === component && (rule.all_off || rule.events_off.includes(name)));
}

export function createClickstreamGate({ now = Date.now }: { now?: () => number } = {}): ClickstreamGate {
  let config: ClickstreamClientConfig | null = null;
  let disabled = new Set<string>();
  let unsampled = new Set<string>();
  let features = new Set<string>();

  const expired = () => config === null || now() > Date.parse(config.expires_at);

  const feature = (key: string): boolean => {
    if (!config?.enabled || !features.has(key)) return false;
    // Sensitive capture fails closed once the config is stale.
    return !(config.sensitive_features.includes(key) && expired());
  };

  return {
    set(next) {
      config = next;
      disabled = new Set(next.disabled_events);
      unsampled = new Set(next.unsampled_events);
      features = new Set(next.features);
    },
    current: () => config,
    version: () => config?.version ?? 0,
    feature,
    allows(name, context = {}) {
      if (!config) return LEGACY_EVENTS.has(name);
      if (!config.enabled || disabled.has(name)) return false;
      if (context.screen && blockedOnScreen(config, name, context.screen)) return false;
      if (context.component && blockedOnComponent(config, name, context.component)) return false;
      return unsampled.has(name) || !context.sessionId || inSample(context.sessionId, config.sample_rate);
    },
    mayRecord(screen) {
      if (!config || !feature('screen_recording')) return false;
      if (config.excluded_screens.some((pattern) => screenMatches(pattern, screen))) return false;
      const rules = config.screen_rules.filter((rule) => screenMatches(rule.screen, screen));
      return rules.length > 0 && rules.every((rule) => !rule.all_off) && rules.some((rule) => rule.record);
    },
    inReplaySample: (sessionId) => config !== null && inSample(sessionId, config.replay_sample_rate),
  };
}

export interface ConfigRefresherOptions {
  gate: ClickstreamGate;
  /** Fetches the config for this app (platform, version) — the GraphQL `clickstreamClientConfig` query. */
  load: () => Promise<ClickstreamClientConfig>;
  onError?: (error: unknown) => void;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

const MIN_REFRESH_MS = 30_000;
const MAX_RETRY_MS = 10 * 60_000;

/**
 * Keeps the gate's config fresh: fetches now, then every `refresh_seconds`; a
 * failed fetch retries with a doubling delay (30 s up to 10 min) and leaves the
 * last config in force. `refresh()` fetches at once (an app coming back to the
 * front, a person signing in). Never throws into the app.
 */
export function createConfigRefresher(options: ConfigRefresherOptions) {
  const setTimer = options.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const clearTimer = options.clearTimer ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  let handle: unknown = null;
  let failures = 0;
  let stopped = false;

  const schedule = (ms: number) => {
    if (stopped) return;
    if (handle !== null) clearTimer(handle);
    handle = setTimer(() => {
      handle = null;
      // refresh() catches its own failures (they go to onError): it never rejects.
      refresh();
    }, ms);
  };

  async function refresh(): Promise<void> {
    try {
      const config = await options.load();
      options.gate.set(config);
      failures = 0;
      schedule(Math.max(MIN_REFRESH_MS, config.refresh_seconds * 1000));
    } catch (error) {
      failures += 1;
      options.onError?.(error);
      schedule(Math.min(MAX_RETRY_MS, MIN_REFRESH_MS * 2 ** (failures - 1)));
    }
  }

  return {
    refresh,
    stop() {
      stopped = true;
      if (handle !== null) clearTimer(handle);
      handle = null;
    },
  };
}
