import type { StatusColorMap } from '@duncit/ui';
import type { Translate } from '@duncit/table';

/**
 * What the simulator says about a value the server sends. The server sends data
 * keys, never copy; each maps to a translation key written out whole, because
 * the shipped-key gate reads source for the literal.
 */
export type KeyMap = Readonly<Record<string, string>>;

export const ENVIRONMENT_KEY: KeyMap = {
  STAGING: 'simulator.environment.staging',
  PRODUCTION: 'simulator.environment.production',
  DEVELOPMENT: 'simulator.environment.development',
  LOCAL: 'simulator.environment.local',
  CUSTOM: 'simulator.environment.custom',
};

export const ENVIRONMENT_COLOR: StatusColorMap = {
  STAGING: 'info',
  PRODUCTION: 'error',
  DEVELOPMENT: 'default',
  LOCAL: 'default',
  CUSTOM: 'default',
};

export const BROWSER_KEY: KeyMap = {
  CHROMIUM: 'simulator.browser.chromium',
  FIREFOX: 'simulator.browser.firefox',
  WEBKIT: 'simulator.browser.webkit',
};

export const NETWORK_KEY: KeyMap = {
  NONE: 'simulator.network.none',
  FAST_4G: 'simulator.network.fast4g',
  SLOW_4G: 'simulator.network.slow4g',
  SLOW_3G: 'simulator.network.slow3g',
  OFFLINE: 'simulator.network.offline',
};

export const ACTOR_KEY: KeyMap = {
  HUMAN: 'simulator.actor.human',
  AI: 'simulator.actor.ai',
  SYSTEM: 'simulator.actor.system',
};

export const RESULT_KEY: KeyMap = {
  OK: 'simulator.result.ok',
  FAILED: 'simulator.result.failed',
  DENIED: 'simulator.result.denied',
  INFO: 'simulator.result.info',
};

export const RESULT_COLOR: StatusColorMap = { OK: 'success', FAILED: 'error', DENIED: 'warning', INFO: 'default' };

/** The label of a value, or the value itself when it has none yet. */
export function labelOf(map: KeyMap, value: string, t: Translate): string {
  const key = map[value];
  return key ? t(key) : value;
}

/** A map as the options of a select or an enum column. */
export const optionsOf = (map: KeyMap, t: Translate): { value: string; label: string }[] =>
  Object.keys(map).map((value) => ({ value, label: labelOf(map, value, t) }));
