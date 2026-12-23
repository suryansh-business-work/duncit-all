import { WorkerError } from '../errors.ts';
import { runTool, type Spawn } from '../util/run.ts';

/**
 * One PulseAudio null sink per session. The session's browser plays into it
 * (PULSE_SINK), and ffmpeg records its monitor — so two calls at once never
 * hear each other, and nothing the bot could say is ever in the recording.
 */

export interface Sink {
  name: string;
  /** The module index pactl answered, which unloads it again. */
  module: string;
}

export interface Sinks {
  create: (sessionId: string) => Promise<Sink>;
  remove: (sink: Sink) => Promise<void>;
}

const PACTL_TIMEOUT_MS = 10_000;

/** A sink name PulseAudio accepts for any valid session id. */
export const sinkName = (sessionId: string): string => `notetaker_${sessionId.replaceAll('-', '_')}`;

/** What ffmpeg records: everything played into the sink. */
export const monitorOf = (sink: Sink): string => `${sink.name}.monitor`;

export function pulseSinks(pactl: string, spawn?: Spawn): Sinks {
  return {
    async create(sessionId) {
      const name = sinkName(sessionId);
      const answer = await runTool(pactl, ['load-module', 'module-null-sink', `sink_name=${name}`, `sink_properties=device.description=${name}`], PACTL_TIMEOUT_MS, spawn);
      const module = answer.trim();
      if (!/^\d+$/.test(module)) throw new WorkerError('AUDIO_FAILED', 'PulseAudio did not create the sink', 500);
      return { name, module };
    },
    async remove(sink) {
      await runTool(pactl, ['unload-module', sink.module], PACTL_TIMEOUT_MS, spawn);
    },
  };
}
