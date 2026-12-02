import {
  createReplayBuffer,
  screenMatches,
  type ClickstreamGate,
  type ReplayChunk,
} from '@duncit/user-core';

/**
 * UI-state session replay for the apps: not pixels and never text, a
 * wireframe — the boxes of the tracked components on screen and where the
 * finger landed — as deltas (a frame only when the boxes changed), buffered
 * and uploaded by the shared replay buffer as UI_STATE chunks. Runs only while
 * UI State Delta Capture is on, this session is in the replay sample and the
 * screen is not excluded; a refusal from the server stops it for the session.
 */

export interface WireBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WireFrame {
  t: number;
  screen: string;
  components: WireBox[];
  touch?: { x: number; y: number };
}

interface ReplayOptions {
  gate: ClickstreamGate;
  sessionId: () => string;
  screen: () => string;
  upload: (chunk: ReplayChunk) => Promise<{ stored: boolean; reason: string | null }>;
  now?: () => number;
}

/** Excluded outright, or every event off by a screen rule — the server's own test. */
export function screenExcluded(gate: ClickstreamGate, screen: string): boolean {
  const config = gate.current();
  if (!config) return true;
  if (config.excluded_screens.some((pattern) => screenMatches(pattern, screen))) return true;
  return config.screen_rules.some((rule) => screenMatches(rule.screen, screen) && rule.all_off);
}

export function createUiStateReplay(options: ReplayOptions) {
  const now = options.now ?? Date.now;
  let buffer: ReturnType<typeof createReplayBuffer> | null = null;
  let active = false;
  let lastBoxes = '';

  const wanted = (): boolean => {
    const session = options.sessionId();
    return (
      Boolean(session) &&
      options.gate.feature('ui_state_delta') &&
      options.gate.inReplaySample(session) &&
      !screenExcluded(options.gate, options.screen())
    );
  };

  const push = (frame: WireFrame) => {
    if (active && buffer && !buffer.isStopped()) buffer.push(frame);
  };

  return {
    /** Re-decides after a screen change, a config refresh or the app coming back. */
    sync(): void {
      const next = wanted();
      if (!next && active) buffer?.flush();
      active = next;
      lastBoxes = '';
      if (active) {
        buffer ??= createReplayBuffer({
          kind: 'UI_STATE',
          sessionId: options.sessionId,
          screen: options.screen,
          upload: options.upload,
        });
      }
    },
    /** The tracked components' boxes now; sent only when they changed. */
    layout(components: WireBox[]): void {
      const key = JSON.stringify(components);
      if (!active || key === lastBoxes) return;
      lastBoxes = key;
      push({ t: now(), screen: options.screen(), components });
    },
    touch(point: { x: number; y: number }): void {
      push({ t: now(), screen: options.screen(), components: [], touch: point });
    },
    /** The app is going to the background: send what is buffered. */
    flush(): void {
      buffer?.flush();
    },
    isActive: () => active,
  };
}

export type UiStateReplay = ReturnType<typeof createUiStateReplay>;
