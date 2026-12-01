import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import type { Graph } from './allowlist.js';
import { count, list, text } from './util.js';

/**
 * The way round a ComfyUI that renders but cannot save a video: Windows' Smart
 * App Control, for one, blocks the library it writes MP4 with. The same graph is
 * run to its frames instead, which ComfyUI still has from the run that could not
 * be saved, and ffmpeg on this computer makes the clip of them.
 */

/** What makes a clip of numbered PNG frames. */
export interface Encoder {
  available: () => Promise<boolean>;
  encode: (dir: string, fps: number, target: string, signal: AbortSignal) => Promise<void>;
}

const run = promisify(execFile);
const COMMAND = 'ffmpeg';
const CHECK_MS = 10_000;
const NUMBERS = 5;

/** The name of the frame at this place, as `ffmpeg.encode` reads it. */
export const frameName = (index: number): string => `${String(index + 1).padStart(NUMBERS, '0')}.png`;

export const ffmpeg: Encoder = {
  available: async () => {
    try {
      await run(COMMAND, ['-version'], { timeout: CHECK_MS, windowsHide: true });
      return true;
    } catch {
      return false;
    }
  },
  encode: async (dir, fps, target, signal) => {
    const input = ['-framerate', String(fps), '-i', `%0${NUMBERS}d.png`];
    const video = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
    await run(COMMAND, ['-y', '-hide_banner', '-loglevel', 'error', ...input, ...video, target], { cwd: dir, signal, windowsHide: true });
  },
};

/** Whether this computer's clips are saved as frames: found out from the first one ComfyUI could not save. */
export class FrameSaver {
  on = false;

  constructor(readonly encoder: Encoder = ffmpeg) {}
}

/**
 * The run a clip's frames are rendered under: always the same one for the same
 * clip, so a bridge that was restarted finds it again instead of rendering it.
 */
export function framesRunId(runId: string): string {
  const hex = createHash('sha256').update(`frames ${runId}`).digest('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), `4${hex.slice(13, 16)}`, `8${hex.slice(17, 20)}`, hex.slice(20, 32)].join('-');
}

/** The graph up to its frames, and how fast they play; null for one that does not end in a saved video of frames. */
export function framesGraph(graph: Graph, outputNode: string): { graph: Graph; fps: number } | null {
  const videoNode = text(list(graph[outputNode]?.inputs.video)[0]);
  const video = graph[videoNode];
  const images = video?.inputs.images;
  const fps = count(video?.inputs.fps);
  if (video?.class_type !== 'CreateVideo' || !Array.isArray(images) || fps <= 0) return null;
  const rest = Object.entries(graph).filter(([id]) => id !== outputNode && id !== videoNode);
  return { graph: { ...Object.fromEntries(rest), [outputNode]: { class_type: 'PreviewImage', inputs: { images } } }, fps };
}
