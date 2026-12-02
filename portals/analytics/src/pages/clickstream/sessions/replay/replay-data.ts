/**
 * Reading what the replay and recording links point at: gzipped JSON, opened
 * in the browser with `DecompressionStream`. A link served with its own
 * Content-Encoding arrives already inflated, so the gzip magic bytes decide.
 */

const GZIP_MAGIC = [0x1f, 0x8b];

export const isGzip = (bytes: Uint8Array) => bytes.length > 1 && bytes[0] === GZIP_MAGIC[0] && bytes[1] === GZIP_MAGIC[1];

/** The text inside a (possibly gzipped) buffer. */
export async function inflateText(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  if (!isGzip(bytes)) return new TextDecoder().decode(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/** Fetches one signed link and parses the JSON inside it. */
export async function fetchGzipJson(url: string, fetcher: typeof fetch = fetch): Promise<unknown> {
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return JSON.parse(await inflateText(await response.arrayBuffer()));
}

/** One app wireframe frame: where each component sat at a moment, and the finger if it was down. */
export interface WireComponent {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WireFrame {
  /** Milliseconds from the start of the session. */
  t: number;
  screen: string;
  components: WireComponent[];
  touch?: { x: number; y: number } | null;
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/**
 * A UI_STATE / SNAPSHOT chunk's deltas on the session's clock. A `t` that
 * looks like an epoch timestamp is read against the session start; a small
 * one is relative to the chunk's own start.
 */
export function toWireFrames(raw: unknown, sessionStartMs: number, chunkStartMs: number): WireFrame[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): WireFrame[] => {
    if (!item || typeof item !== 'object') return [];
    const entry = item as Record<string, unknown>;
    if (!isNumber(entry.t)) return [];
    const t = entry.t > 1e12 ? entry.t - sessionStartMs : chunkStartMs - sessionStartMs + entry.t;
    const components = Array.isArray(entry.components)
      ? entry.components.filter((c): c is WireComponent => {
          const one = c as Record<string, unknown>;
          return typeof one?.id === 'string' && isNumber(one.x) && isNumber(one.y) && isNumber(one.w) && isNumber(one.h);
        })
      : [];
    const touch = entry.touch as Record<string, unknown> | undefined;
    return [
      {
        t: Math.max(0, t),
        screen: typeof entry.screen === 'string' ? entry.screen : '',
        components,
        touch: touch && isNumber(touch.x) && isNumber(touch.y) ? { x: touch.x, y: touch.y } : null,
      },
    ];
  });
}

/**
 * What the screen looked like at `ms`: every delta up to then merged by
 * component id, starting over whenever the screen changes. The touch is only
 * the latest frame's.
 */
export function wireframeAt(frames: readonly WireFrame[], ms: number): WireFrame | null {
  let state: WireFrame | null = null;
  for (const frame of frames) {
    if (frame.t > ms) break;
    const previous: WireFrame | null = state;
    if (previous === null || previous.screen !== frame.screen) {
      state = { ...frame, components: [...frame.components] };
      continue;
    }
    const byId = new Map<string, WireComponent>();
    for (const component of previous.components) byId.set(component.id, component);
    for (const component of frame.components) byId.set(component.id, component);
    state = { t: frame.t, screen: frame.screen, components: [...byId.values()], touch: frame.touch ?? null };
  }
  return state;
}

/** One screen-recording frame: when it was taken and the JPEG itself. */
export interface RecordingFrame {
  t_ms: number;
  data_b64: string;
}

export function toRecordingFrames(raw: unknown): RecordingFrame[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is RecordingFrame => isNumber((item as RecordingFrame)?.t_ms) && typeof (item as RecordingFrame)?.data_b64 === 'string');
}
