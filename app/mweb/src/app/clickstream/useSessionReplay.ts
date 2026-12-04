import { useEffect, useRef } from 'react';
import { createReplayBuffer, screenMatches } from '@duncit/user-core';
import { logs } from '@duncit/logs';
import { productTracker } from '../productAnalytics';
import { clickstreamGate } from './gate';
import { uploadReplayChunk } from './replayUpload';

/**
 * Session replay for mWeb: rrweb records the page's sanitized structure and its
 * changes (not pixels), loaded only when Session Replay is on, this session is
 * in the replay sample and the screen is not excluded — so every other visitor
 * downloads nothing extra. Every input is masked on the device, elements
 * marked .cs-block are left out entirely, and recording stops on an excluded
 * screen (sign-in, payment, chat…) and starts again after it.
 */

type StopRecording = () => void;

const BLOCK_CLASS = 'cs-block';

function screenExcluded(screen: string): boolean {
  const config = clickstreamGate.current();
  if (!config) return true;
  if (config.excluded_screens.some((pattern) => screenMatches(pattern, screen))) return true;
  return config.screen_rules.some((rule) => screenMatches(rule.screen, screen) && rule.all_off);
}

export function useSessionReplay(screen: string) {
  const stopRef = useRef<StopRecording | null>(null);
  const bufferRef = useRef<ReturnType<typeof createReplayBuffer> | null>(null);
  // The route being recorded, even before the tracker has logged it as a screen view.
  const screenRef = useRef(screen);
  screenRef.current = screen;

  useEffect(() => {
    const tracker = productTracker();
    const sessionId = tracker.sessionId();
    const wanted = Boolean(sessionId) && clickstreamGate.feature('session_replay') && clickstreamGate.inReplaySample(sessionId) && !screenExcluded(screen);
    if (!wanted) {
      stopRef.current?.();
      stopRef.current = null;
      bufferRef.current?.flush();
      return undefined;
    }
    if (stopRef.current) return undefined;
    bufferRef.current ??= createReplayBuffer({
      kind: 'DOM',
      sessionId: () => tracker.sessionId(),
      screen: () => screenRef.current,
      upload: uploadReplayChunk,
      onStop: () => {
        stopRef.current?.();
        stopRef.current = null;
      },
    });
    const buffer = bufferRef.current;
    if (buffer.isStopped()) return undefined;
    let cancelled = false;
    import('rrweb')
      .then(({ record }) => {
        if (cancelled || stopRef.current) return;
        const stop = record({
          emit: (event) => buffer.push(event),
          maskAllInputs: true,
          blockClass: BLOCK_CLASS,
          // Pointer moves are throttled hard and scrolls kept to their settle points: structure, not a video.
          sampling: { mousemove: 500, scroll: 300, input: 'last' },
          recordCanvas: false,
          collectFonts: false,
        });
        stopRef.current = stop ?? null;
      })
      .catch((error: unknown) => logs.mWeb.warn('clickstream', 'replay', { error, msg: 'Session replay could not start' }));
    return () => {
      cancelled = true;
    };
  }, [screen]);

  // The tab is closing or going to the background: send what is buffered.
  useEffect(() => {
    const onHide = () => bufferRef.current?.flush();
    globalThis.window.addEventListener('pagehide', onHide);
    return () => {
      globalThis.window.removeEventListener('pagehide', onHide);
      stopRef.current?.();
      stopRef.current = null;
    };
  }, []);
}
