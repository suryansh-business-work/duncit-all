import { DEFAULT_SIMULATOR_SETTINGS, SimulatorSettingsModel, type SimulatorSettings } from './simulatorSettings.model';

/**
 * The settings every operation reads, held for a few seconds: the log alone
 * asks for them on every line it writes. A change clears the copy at once.
 */

export const SETTINGS_KEY = 'SIMULATOR';
const TTL_MS = 10_000;

let cached: { value: SimulatorSettings; until: number } | null = null;

export function clearSimulatorSettings(): void {
  cached = null;
}

export function plainSettings(raw: Partial<SimulatorSettings> | null): SimulatorSettings {
  const base = DEFAULT_SIMULATOR_SETTINGS;
  return {
    emergency_stop: raw?.emergency_stop ?? base.emergency_stop,
    limits: { ...base.limits, ...raw?.limits },
    recording: { ...base.recording, ...raw?.recording },
    retention: { ...base.retention, ...raw?.retention },
    production: { ...base.production, ...raw?.production },
    automation: { ...base.automation, ...raw?.automation },
    publishing: { ...base.publishing, ...raw?.publishing },
    video: { ...base.video, ...raw?.video },
    resource_hosts: [...(raw?.resource_hosts ?? base.resource_hosts)],
  };
}

export async function simulatorSettings(): Promise<SimulatorSettings> {
  if (cached && cached.until > Date.now()) return cached.value;
  const row = await SimulatorSettingsModel.findOne({ key: SETTINGS_KEY }).lean();
  const value = plainSettings(row);
  cached = { value, until: Date.now() + TTL_MS };
  return value;
}
