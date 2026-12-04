import { AppState } from 'react-native';
import { parse } from 'graphql';
import type { ProductTracker } from '@duncit/user-core';

import { gateWith } from '@/utils/clickstream-fixture';
import { onOperationTiming, operationName, startOperationTiming } from '../clickstream/apiTiming';
import { errorName, watchApiTiming, watchFatalErrors, watchMemory } from '../clickstream/health';

const fakeTracker = () =>
  ({ track: jest.fn(), flush: jest.fn(async () => undefined) }) as unknown as ProductTracker & {
    track: jest.Mock;
    flush: jest.Mock;
  };

afterEach(() => onOperationTiming(null));

describe('operation timing', () => {
  it('names an operation by what its document declares', () => {
    expect(operationName(parse('query PodDetails { a }'))).toBe('PodDetails');
    expect(operationName(parse('{ a }'))).toBe('anonymous');
    expect(operationName(parse('fragment F on Pod { a }'))).toBe('anonymous');
  });

  it('reports a call’s name, time and outcome to the listener', () => {
    const listener = jest.fn();
    onOperationTiming(listener);
    let time = 100;
    const done = startOperationTiming(parse('query PodDetails { a }'), () => time);
    time = 350;
    done(true, true);
    expect(listener).toHaveBeenCalledWith({
      operation: 'PodDetails',
      duration_ms: 250,
      failed: true,
      network: true,
    });
  });

  it('never times the clickstream’s own calls, nor anything without a listener', () => {
    const listener = jest.fn();
    startOperationTiming(parse('query PodDetails { a }'))(false, false);
    onOperationTiming(listener);
    startOperationTiming(parse('mutation MobileRecordAppEvents { a }'))(false, false);
    startOperationTiming(parse('query MobileClickstreamClientConfig { a }'))(false, false);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('watchApiTiming', () => {
  const report = (duration_ms: number, failed = false, network = false) =>
    startOperationTiming(
      parse('query Feed { a }'),
      (() => {
        let first = true;
        return () => {
          const value = first ? 0 : duration_ms;
          first = false;
          return value;
        };
      })(),
    )(failed, network);

  it('sends api_slow past the config’s threshold, network_failure for unanswered calls, and samples 1 in 20', () => {
    const tracker = fakeTracker();
    const stop = watchApiTiming(tracker, gateWith([], { slow_api_ms: 1_000 }));
    report(1_200);
    expect(tracker.track).toHaveBeenCalledWith('api_slow', {
      properties: { operation: 'Feed' },
      durationMs: 1_200,
    });
    report(30, true, true);
    expect(tracker.track).toHaveBeenCalledWith('network_failure', {
      properties: { operation: 'Feed' },
      micro: { action_status: 'failure' },
    });
    for (let call = 3; call <= 19; call += 1) report(10);
    expect(tracker.track).not.toHaveBeenCalledWith('api_latency', expect.anything());
    report(10, true);
    expect(tracker.track).toHaveBeenCalledWith('api_latency', {
      properties: { operation: 'Feed' },
      durationMs: 10,
      micro: { action_status: 'failure' },
    });
    for (let call = 21; call <= 40; call += 1) report(10);
    expect(tracker.track).toHaveBeenLastCalledWith(
      'api_latency',
      expect.objectContaining({ micro: { action_status: 'success' } }),
    );
    stop();
    tracker.track.mockClear();
    report(5_000);
    expect(tracker.track).not.toHaveBeenCalled();
  });

  it('calls nothing slow before the first config', () => {
    const tracker = fakeTracker();
    const { createClickstreamGate } =
      jest.requireActual<typeof import('@duncit/user-core')>('@duncit/user-core');
    watchApiTiming(tracker, createClickstreamGate());
    report(60_000);
    expect(tracker.track).not.toHaveBeenCalled();
  });
});

describe('errors', () => {
  it('names an error by its type only', () => {
    expect(errorName(new TypeError('secret text'))).toBe('TypeError');
    expect(errorName('a string')).toBe('Error');
    const long = new Error('x');
    long.name = 'N'.repeat(100);
    expect(errorName(long)).toHaveLength(80);
  });

  it('sends a fatal error as app_crash, flushes, and still hands it to the previous handler', () => {
    const previous = jest.fn();
    let installed: ((error: unknown, isFatal?: boolean) => void) | undefined;
    const errorUtils = {
      getGlobalHandler: () => previous,
      setGlobalHandler: jest.fn((handler) => {
        installed = handler;
      }),
    };
    (globalThis as { ErrorUtils?: unknown }).ErrorUtils = errorUtils;
    const tracker = fakeTracker();
    const restore = watchFatalErrors(tracker);
    const boom = new RangeError('typed text');
    installed?.(boom, false);
    expect(tracker.track).not.toHaveBeenCalled();
    expect(previous).toHaveBeenCalledWith(boom, false);
    installed?.(boom, true);
    expect(tracker.track).toHaveBeenCalledWith('app_crash', {
      micro: { error_code: 'RangeError', action_status: 'failure' },
    });
    expect(tracker.flush).toHaveBeenCalled();
    expect(previous).toHaveBeenCalledWith(boom, true);
    restore();
    expect(errorUtils.setGlobalHandler).toHaveBeenLastCalledWith(previous);
  });

  it('does nothing where there is no ErrorUtils', () => {
    const saved = (globalThis as { ErrorUtils?: unknown }).ErrorUtils;
    delete (globalThis as { ErrorUtils?: unknown }).ErrorUtils;
    const restore = watchFatalErrors(fakeTracker());
    expect(restore()).toBeUndefined();
    (globalThis as { ErrorUtils?: unknown }).ErrorUtils = saved;
  });

  it('sends memory_warning when the system warns, until unsubscribed', () => {
    const remove = jest.fn();
    let warn: (() => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
      if (type === 'memoryWarning') warn = handler as () => void;
      return { remove };
    });
    const tracker = fakeTracker();
    const stop = watchMemory(tracker);
    warn?.();
    expect(tracker.track).toHaveBeenCalledWith('memory_warning');
    stop();
    expect(remove).toHaveBeenCalled();
  });
});
