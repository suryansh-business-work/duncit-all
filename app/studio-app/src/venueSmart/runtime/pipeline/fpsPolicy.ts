import {
  suggestFps,
  type CameraKind,
  type ThermalLevel,
  type VisionFps,
} from '@duncit/venue-vision';

/**
 * How hard the phone may work. Expo exposes no thermal state, so the battery
 * stands in for it: a phone low on charge and unplugged, or in its own power
 * saving mode, is treated as running hot. The rate always restarts from the
 * camera's saved rate, so a phone that is plugged in again goes back up.
 */
export interface PowerReading {
  /** 0..1, or -1 when the phone cannot tell. */
  batteryLevel: number;
  charging: boolean;
  lowPowerMode: boolean;
}

/** At or under this charge, unplugged, the phone is spared hard. */
export const CRITICAL_BATTERY = 0.1;
/** At or under this charge, unplugged, the phone slows down one step. */
export const LOW_BATTERY = 0.2;

export function thermalOf(power: PowerReading): ThermalLevel {
  const known = power.batteryLevel >= 0 && !power.charging;
  if (known && power.batteryLevel <= CRITICAL_BATTERY) return 'critical';
  if (power.lowPowerMode || (known && power.batteryLevel <= LOW_BATTERY)) return 'serious';
  return 'nominal';
}

/**
 * The rate to run now: the saved rate, gentler on a tired battery or when the
 * model cannot keep up (venue-vision's suggestFps — a door never under 10 fps).
 */
export const runningFps = (
  saved: VisionFps,
  power: PowerReading,
  avgInferenceMs: number | null,
  kind: CameraKind,
): VisionFps => suggestFps(saved, thermalOf(power), avgInferenceMs ?? undefined, kind);

/** A running average of the model's time per frame (recent frames weigh more). */
export function averageMs(previous: number | null, sample: number, weight = 0.2): number {
  'worklet';
  return previous === null ? sample : previous + (sample - previous) * weight;
}
