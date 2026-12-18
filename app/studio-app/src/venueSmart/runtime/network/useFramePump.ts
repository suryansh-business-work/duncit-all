import { useEffect, useMemo } from 'react';
import { logs } from '@duncit/logs';

import type { RtspFramesModule } from '../../../../modules/venue-rtsp-frames';
import { readDetectorOutputs } from '../model/outputs';
import { createFramePump, type FramePump } from './framePump';

/** How often the pump looks for a due camera with a new frame. */
export const PUMP_TICK_MS = 20;

/** What the pump needs of the loaded LiteRT model (a fast-tflite TfliteModel fits). */
export interface PumpModel {
  runSync(input: ArrayBuffer[]): ArrayBuffer[];
}

/**
 * The network cameras' shared turn at the on-device model, for as long as
 * the screen is open: frames come from the native stream module, run through
 * the same bundled detector the phone path uses, and only the model's few
 * numbers reach each camera's counting.
 */
export function useFramePump(frames: RtspFramesModule, model: PumpModel): FramePump {
  const pump = useMemo(
    () =>
      createFramePump({
        read: (id, into) => frames.readFrame(id, into),
        run: (input) => readDetectorOutputs(model.runSync([input.buffer])),
        now: Date.now,
      }),
    [frames, model],
  );

  useEffect(() => {
    const timer = setInterval(() => {
      try {
        pump.tick();
      } catch (error) {
        logs.mobileApp.warn('venue-smart', 'networkFrame', {
          message: error instanceof Error ? error.message : 'unknown',
        });
      }
    }, PUMP_TICK_MS);
    return () => clearInterval(timer);
  }, [pump]);

  return pump;
}
