import { BatteryState, usePowerState } from 'expo-battery';
import type { CameraKind, VisionFps } from '@duncit/venue-vision';

import { runningFps, type PowerReading } from './fpsPolicy';

/**
 * The rate to count at right now, and the battery reading it came from (the
 * screen shows "charging" or the charge left): the camera's saved rate,
 * lowered on a tired battery or when the model falls behind.
 */
export function usePowerFps(
  saved: VisionFps,
  kind: CameraKind,
  avgMs: number | null,
): { fps: VisionFps; power: PowerReading } {
  const state = usePowerState();
  const power: PowerReading = {
    batteryLevel: state.batteryLevel,
    charging:
      state.batteryState === BatteryState.CHARGING || state.batteryState === BatteryState.FULL,
    lowPowerMode: state.lowPowerMode,
  };
  return { fps: runningFps(saved, power, avgMs, kind), power };
}
