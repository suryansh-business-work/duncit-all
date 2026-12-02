import { useEffect, useState } from 'react';
import type { ClickstreamReplayChunk } from '@duncit/gql-types';
import { fetchGzipJson, toWireFrames, type WireFrame } from './replay-data';

export interface LoadedReplay {
  loading: boolean;
  error: unknown;
  /** rrweb events of the DOM chunks, in time order. */
  domEvents: Array<{ timestamp: number }>;
  /** Wireframe deltas of the UI_STATE / SNAPSHOT chunks, on the session clock. */
  frames: WireFrame[];
}

const hasTimestamp = (event: unknown): event is { timestamp: number } =>
  typeof (event as { timestamp?: unknown })?.timestamp === 'number';

/**
 * Downloads and opens every chunk of a replay, in order. A chunk that fails
 * fails the load (the player then falls back to the event timeline) rather
 * than showing a replay with a silent hole.
 */
export function useReplayChunks(chunks: readonly Pick<ClickstreamReplayChunk, 'seq' | 'kind' | 'url' | 'started_at'>[], sessionStart: string): LoadedReplay {
  const [state, setState] = useState<LoadedReplay>({ loading: chunks.length > 0, error: null, domEvents: [], frames: [] });
  useEffect(() => {
    let live = true;
    if (chunks.length === 0) {
      setState({ loading: false, error: null, domEvents: [], frames: [] });
      return undefined;
    }
    setState((current) => ({ ...current, loading: true, error: null }));
    const startMs = Date.parse(sessionStart);
    const ordered = [...chunks].sort((a, b) => a.seq - b.seq);
    Promise.all(ordered.map((chunk) => fetchGzipJson(chunk.url)))
      .then((bodies) => {
        if (!live) return;
        const domEvents: Array<{ timestamp: number }> = [];
        const frames: WireFrame[] = [];
        bodies.forEach((body, index) => {
          const chunk = ordered[index];
          if (chunk.kind === 'DOM') domEvents.push(...(Array.isArray(body) ? body.filter(hasTimestamp) : []));
          else frames.push(...toWireFrames(body, startMs, Date.parse(chunk.started_at)));
        });
        domEvents.sort((a, b) => a.timestamp - b.timestamp);
        frames.sort((a, b) => a.t - b.t);
        setState({ loading: false, error: null, domEvents, frames });
      })
      .catch((error: unknown) => {
        if (live) setState({ loading: false, error, domEvents: [], frames: [] });
      });
    return () => {
      live = false;
    };
  }, [chunks, sessionStart]);
  return state;
}
