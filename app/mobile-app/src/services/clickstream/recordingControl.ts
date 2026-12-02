import type { ClickstreamGate } from '@duncit/user-core';
import { logs } from '@duncit/logs';

import type { Rules } from './recording';

/**
 * The native side of screen recording, kept apart so a build without it is
 * safe: `react-native-view-shot` and `expo-battery` are loaded only when a
 * recording is about to start, and an app built before they were added (no
 * native module) simply never records instead of crashing.
 */

interface ViewShotModule {
  captureRef: (
    view: unknown,
    options: { format: 'jpg'; quality: number; result: 'base64'; width: number; height: number },
  ) => Promise<string>;
}

interface BatteryModule {
  getBatteryLevelAsync: () => Promise<number>;
}

type ModuleName = 'react-native-view-shot' | 'expo-battery';

/* eslint-disable @typescript-eslint/no-require-imports -- optional native modules, absent on older builds */
const REQUIRE: Readonly<Record<ModuleName, () => unknown>> = {
  'react-native-view-shot': () => require('react-native-view-shot'),
  'expo-battery': () => require('expo-battery'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

/** Each module is looked for once per launch: a missing one stays missing. */
const loaded = new Map<ModuleName, unknown>();

function load<T>(name: ModuleName): T | null {
  if (loaded.has(name)) return loaded.get(name) as T | null;
  loaded.set(name, null);
  try {
    const module = REQUIRE[name]();
    loaded.set(name, module);
    return module as T;
  } catch (error) {
    logs.mobileApp.warn('clickstream', 'recordingModule', { error, module: name });
    return null;
  }
}

let root: unknown = null;

/** The app's root view, captured frame by frame. */
export function setRecordingRoot(view: unknown): void {
  root = view;
}

/** One JPEG of the root view, base64; null without a root or the module. */
export async function captureRoot(width: number, height: number): Promise<string | null> {
  const shot = load<ViewShotModule>('react-native-view-shot');
  if (!shot || !root) return null;
  return shot.captureRef(root, { format: 'jpg', quality: 0.5, result: 'base64', width, height });
}

/** The battery level in percent; null when it cannot be read (a simulator, an older build). */
export async function batteryPercent(): Promise<number | null> {
  const battery = load<BatteryModule>('expo-battery');
  if (!battery) return null;
  const level = await battery.getBatteryLevelAsync().catch(() => -1);
  return level < 0 ? null : Math.round(level * 100);
}

export interface RecordingContext {
  gate: ClickstreamGate;
  screen: string;
  consent: boolean;
  network: string;
  battery: () => Promise<number | null>;
}

/** The rules to record this screen under, or null when anything says no. */
export async function recordingRules(context: RecordingContext): Promise<Rules | null> {
  const config = context.gate.current();
  if (!config || !context.consent || !context.gate.mayRecord(context.screen)) return null;
  const rules = config.recording;
  if (rules.wifi_only && context.network !== 'wifi') return null;
  if (rules.min_battery_pct > 0) {
    const battery = await context.battery();
    if (battery === null || battery < rules.min_battery_pct) return null;
  }
  return rules;
}
