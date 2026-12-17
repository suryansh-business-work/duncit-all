import { shouldProcessFrame } from '@duncit/venue-vision';

import { MODEL_INPUT_BYTES } from '../model/modelSpec';
import type { DetectorOutputs } from '../model/outputs';
import type { OnDetections } from '../model/useDetector';

/** One network camera taking turns at the model. */
export interface PumpStream {
  id: string;
  /** Its rate right now (the battery and the model's pace may lower it). */
  fps: () => number;
  deliver: OnDetections;
}

export interface PumpParts {
  /** Copies the stream's newest frame into `into`: its time (ms), or 0 when none is new. */
  read: (id: string, into: Uint8Array) => number;
  /** The model on one 320×320 RGB frame; null when its outputs are not the detector's. */
  run: (input: Uint8Array<ArrayBuffer>) => DetectorOutputs | null;
  now: () => number;
}

export interface FramePump {
  add: (stream: PumpStream) => void;
  remove: (id: string) => void;
  /** One turn; true when a frame went through the model. */
  tick: () => boolean;
}

/**
 * The one model shared by every network camera on this phone, in turns:
 * each tick the next camera (round-robin) that is due at its rate and has a
 * new frame goes through the model, so no camera starves another and the
 * phone runs at most one model at a time. The frame is read into one reused
 * buffer and overwritten by the next: nothing is kept.
 */
export function createFramePump(parts: PumpParts): FramePump {
  let streams: PumpStream[] = [];
  const lastRun = new Map<string, number>();
  const input = new Uint8Array(MODEL_INPUT_BYTES);
  let cursor = 0;

  const remove = (id: string) => {
    streams = streams.filter((stream) => stream.id !== id);
    lastRun.delete(id);
    cursor = 0;
  };

  return {
    add: (stream) => {
      remove(stream.id);
      streams = [...streams, stream];
    },
    remove,
    tick: () => {
      const now = parts.now();
      const order = [...streams.slice(cursor), ...streams.slice(0, cursor)];
      for (const [step, stream] of order.entries()) {
        if (!shouldProcessFrame(lastRun.get(stream.id) ?? null, now, stream.fps())) continue;
        const at = parts.read(stream.id, input);
        if (at <= 0) continue;
        lastRun.set(stream.id, now);
        cursor = (cursor + step + 1) % streams.length;
        const started = parts.now();
        const outputs = parts.run(input);
        // The model is shared: one camera's frame costs a whole turn round all of them.
        const ms = (parts.now() - started) * streams.length;
        if (outputs) stream.deliver(outputs, at, ms);
        return true;
      }
      return false;
    },
  };
}
