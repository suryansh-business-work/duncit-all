import { EventEmitter } from 'node:events';
import { logs as logsApi } from '@opentelemetry/api-logs';
import { logs } from '../../log';
import { flushLogs, FLUSH_TIMEOUT_MS, PERSIST_GRACE_MS, registerProcessHandlers } from '../../processHandlers';

jest.mock('../../log', () => ({ logs: { server: { error: jest.fn() } } }));
jest.mock('@opentelemetry/api-logs', () => ({ logs: { getLoggerProvider: jest.fn() } }));

const providerWith = (forceFlush?: jest.Mock) => (forceFlush ? { getLogger: jest.fn(), forceFlush } : { getLogger: jest.fn() });

let consoleError: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  process.env.RELEASE_SHA = 'f3aac70ec';
  jest.mocked(logsApi.getLoggerProvider).mockReturnValue(providerWith(jest.fn().mockResolvedValue(undefined)) as never);
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.useRealTimers();
  delete process.env.RELEASE_SHA;
  consoleError.mockRestore();
});

describe('unhandledRejection', () => {
  it('is logged as a non-fatal globalError with the release, and the process keeps running', () => {
    const target = new EventEmitter();
    const exit = jest.fn();
    registerProcessHandlers({ target, exit });
    const reason = new Error('nobody awaited me');
    target.emit('unhandledRejection', reason);
    expect(logs.server.error).toHaveBeenCalledWith('process', 'globalError', {
      error: reason,
      event: 'unhandledRejection',
      fatal: false,
      release: 'f3aac70ec',
    });
    expect(exit).not.toHaveBeenCalled();
  });
});

describe('uncaughtException', () => {
  it('logs a fatal globalError, writes to stderr, flushes the exporters, then exits with 1', async () => {
    const forceFlush = jest.fn().mockResolvedValue(undefined);
    jest.mocked(logsApi.getLoggerProvider).mockReturnValue(providerWith(forceFlush) as never);
    const target = new EventEmitter();
    const exit = jest.fn();
    registerProcessHandlers({ target, exit });
    const error = new Error('undefined state');
    target.emit('uncaughtException', error);

    expect(logs.server.error).toHaveBeenCalledWith('process', 'globalError', {
      error,
      event: 'uncaughtException',
      fatal: true,
      release: 'f3aac70ec',
    });
    expect(consoleError).toHaveBeenCalledWith('Uncaught exception — exiting', error);
    expect(forceFlush).toHaveBeenCalledTimes(1);
    expect(exit).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(PERSIST_GRACE_MS);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('exits at once on a second throw while the first is still flushing', () => {
    const target = new EventEmitter();
    const exit = jest.fn();
    registerProcessHandlers({ target, exit });
    target.emit('uncaughtException', new Error('first'));
    target.emit('uncaughtException', new Error('second'));
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
    expect(logs.server.error).toHaveBeenCalledTimes(1);
  });
});

describe('flushLogs', () => {
  it('does not wait past the flush timeout for an exporter that hangs', async () => {
    jest.mocked(logsApi.getLoggerProvider).mockReturnValue(providerWith(jest.fn(() => new Promise(() => undefined))) as never);
    let done = false;
    const flushing = flushLogs().then(() => {
      done = true;
    });
    await jest.advanceTimersByTimeAsync(FLUSH_TIMEOUT_MS - 1);
    expect(done).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await flushing;
    expect(done).toBe(true);
  });

  it('never throws when the exporter fails to flush', async () => {
    jest.mocked(logsApi.getLoggerProvider).mockReturnValue(providerWith(jest.fn().mockRejectedValue(new Error('collector down'))) as never);
    const flushing = flushLogs();
    await jest.advanceTimersByTimeAsync(PERSIST_GRACE_MS);
    await expect(flushing).resolves.toBeUndefined();
  });

  it('only waits out the persist grace with the no-op provider telemetry-less dev runs have', async () => {
    jest.mocked(logsApi.getLoggerProvider).mockReturnValue(providerWith() as never);
    const flushing = flushLogs();
    await jest.advanceTimersByTimeAsync(PERSIST_GRACE_MS);
    await expect(flushing).resolves.toBeUndefined();
  });
});

describe('registering on the real process', () => {
  it('adds one listener per event however often boot calls it, and defaults exit to process.exit', () => {
    const before = {
      rejection: process.listenerCount('unhandledRejection'),
      exception: process.listenerCount('uncaughtException'),
    };
    registerProcessHandlers();
    registerProcessHandlers();
    const added = {
      rejection: process.listeners('unhandledRejection').slice(before.rejection),
      exception: process.listeners('uncaughtException').slice(before.exception),
    };
    expect(added.rejection).toHaveLength(1);
    expect(added.exception).toHaveLength(1);

    const exitSpy = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const onException = added.exception[0] as (error: Error) => void;
    onException(new Error('first'));
    onException(new Error('second'));
    expect(exitSpy).toHaveBeenCalledWith(1);

    exitSpy.mockRestore();
    process.removeListener('unhandledRejection', added.rejection[0] as (...args: unknown[]) => void);
    process.removeListener('uncaughtException', onException);
  });
});
