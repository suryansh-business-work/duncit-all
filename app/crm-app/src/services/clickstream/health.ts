import { AppState } from 'react-native';
import { fireAndForget, logs } from '@duncit/logs';
import { CLICKSTREAM_EVENTS, type ClickstreamGate, type ProductTracker } from '@duncit/user-core';

import { onOperationTiming } from './apiTiming';

/**
 * Performance and errors as the clickstream reads them (twin of mWeb's
 * usePerformanceTracking): slow API calls past the config's threshold, a
 * 1-in-20 sample of every call's time, calls that never got an answer, a
 * screen that failed to render, a fatal JavaScript error, and the system's
 * memory warnings. Only an error's name ever leaves — never its message or
 * stack, which can quote what a person typed.
 */

const API_SAMPLE_EVERY = 20;

/** An error's name, short; 'Error' for anything thrown that is not one. */
export const errorName = (error: unknown): string =>
  error instanceof Error ? error.name.slice(0, 80) : 'Error';

/** Reports every timed GraphQL call; returns the unsubscribe. */
export function watchApiTiming(tracker: ProductTracker, gate: ClickstreamGate): () => void {
  let calls = 0;
  onOperationTiming((timing) => {
    const slowAfter = gate.current()?.slow_api_ms ?? Number.POSITIVE_INFINITY;
    const properties = { operation: timing.operation };
    if (timing.network) {
      tracker.track(CLICKSTREAM_EVENTS.networkFailure, {
        properties,
        micro: { action_status: 'failure' },
      });
    }
    if (timing.duration_ms >= slowAfter) {
      tracker.track(CLICKSTREAM_EVENTS.apiSlow, { properties, durationMs: timing.duration_ms });
    }
    calls += 1;
    if (calls % API_SAMPLE_EVERY === 0) {
      tracker.track(CLICKSTREAM_EVENTS.apiLatency, {
        properties,
        durationMs: timing.duration_ms,
        micro: { action_status: timing.failed ? 'failure' : 'success' },
      });
    }
  });
  return () => onOperationTiming(null);
}

type GlobalHandler = (error: unknown, isFatal?: boolean) => void;

interface ErrorUtilsLike {
  getGlobalHandler(): GlobalHandler;
  setGlobalHandler(handler: GlobalHandler): void;
}

/**
 * A fatal JavaScript error becomes `app_crash`, flushed at once (the app is
 * about to go), then handed on to the handler that was there before — React
 * Native's own crash path is never replaced. Returns the restore.
 */
export function watchFatalErrors(tracker: ProductTracker): () => void {
  const errorUtils = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (!errorUtils) return () => undefined;
  const previous = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error, isFatal) => {
    if (isFatal) {
      tracker.track(CLICKSTREAM_EVENTS.appCrash, {
        micro: { error_code: errorName(error), action_status: 'failure' },
      });
      fireAndForget(tracker.flush(), logs.crmApp, 'crm-app/clickstream', 'crashFlush');
    }
    previous(error, isFatal);
  });
  return () => errorUtils.setGlobalHandler(previous);
}

/** The system says memory is low (iOS); returns the unsubscribe. */
export function watchMemory(tracker: ProductTracker): () => void {
  const subscription = AppState.addEventListener('memoryWarning', () =>
    tracker.track(CLICKSTREAM_EVENTS.memoryWarning),
  );
  return () => subscription.remove();
}
