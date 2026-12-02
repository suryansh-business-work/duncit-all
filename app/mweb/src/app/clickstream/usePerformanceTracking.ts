import { useEffect, useRef } from 'react';
import { CLICKSTREAM_EVENTS } from '@duncit/user-core';
import { productTracker } from '../productAnalytics';
import { onOperationTiming } from './apiTiming';
import { clickstreamGate } from './gate';

/**
 * Performance as the clickstream reads it: how long each screen took to be
 * usable (the route change to the second animation frame after it, the first
 * one from the document's start), slow API calls (past the config's
 * threshold) with a 1-in-20 sample of all call times, requests that never got
 * an answer, and main-thread freezes of a second or more (where the browser
 * reports long tasks). Everything is subject to the Performance Tracking switch
 * through the gate.
 */

const API_SAMPLE_EVERY = 20;
const FREEZE_MS = 1_000;

export function useScreenLoad(path: string) {
  // The first screen counts from the document's start; every later one from its route change.
  const initial = useRef(true);
  useEffect(() => {
    const started = initial.current ? 0 : performance.now();
    initial.current = false;
    let cancelled = false;
    // Two frames after the route change the new screen has painted; without animation frames, a timer stands in.
    const nextFrame = globalThis.requestAnimationFrame?.bind(globalThis) ?? ((run: () => void) => globalThis.setTimeout(run, 16));
    nextFrame(() => {
      nextFrame(() => {
        if (!cancelled) productTracker().track(CLICKSTREAM_EVENTS.screenLoad, { durationMs: performance.now() - started });
      });
    });
    return () => {
      cancelled = true;
    };
  }, [path]);
}

export function usePerformanceTracking() {
  useEffect(() => {
    let calls = 0;
    onOperationTiming((timing) => {
      const tracker = productTracker();
      const slowAfter = clickstreamGate.current()?.slow_api_ms ?? Number.POSITIVE_INFINITY;
      const properties = { operation: timing.operation };
      if (timing.network) tracker.track(CLICKSTREAM_EVENTS.networkFailure, { properties, micro: { action_status: 'failure' } });
      if (timing.duration_ms >= slowAfter) tracker.track(CLICKSTREAM_EVENTS.apiSlow, { properties, durationMs: timing.duration_ms });
      calls += 1;
      if (calls % API_SAMPLE_EVERY === 0) tracker.track(CLICKSTREAM_EVENTS.apiLatency, { properties, durationMs: timing.duration_ms, micro: { action_status: timing.failed ? 'failure' : 'success' } });
    });
    let observer: PerformanceObserver | null = null;
    if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
      observer = new PerformanceObserver((list) => {
        list.getEntries().filter((entry) => entry.duration >= FREEZE_MS).forEach((entry) => productTracker().track(CLICKSTREAM_EVENTS.uiFreeze, { durationMs: entry.duration }));
      });
      observer.observe({ type: 'longtask', buffered: false });
    }
    return () => {
      onOperationTiming(null);
      observer?.disconnect();
    };
  }, []);
}

/** A page that failed to render (caught by its error boundary): its error's name, never its message or stack. */
export function reportRenderError(error: unknown): void {
  const code = error instanceof Error ? error.name.slice(0, 80) : 'Error';
  productTracker().track(CLICKSTREAM_EVENTS.renderError, { micro: { error_code: code, action_status: 'failure' } });
}
