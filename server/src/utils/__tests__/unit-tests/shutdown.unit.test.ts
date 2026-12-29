/**
 * The exit on SIGTERM/SIGINT: after the queue jobs finish, after the drain time
 * when they do not, and never silently when closing them throws.
 */
const closeWorkers = jest.fn();
const warn = jest.fn();
const error = jest.fn();

jest.mock('@config/queue', () => ({ closeWorkers: () => closeWorkers() }));
jest.mock('@observability/log', () => ({
  logs: { server: { info: jest.fn(), warn: (...a: unknown[]) => warn(...a), error: (...a: unknown[]) => error(...a) } },
}));

import { DRAIN_MS, drainOnShutdown } from '@utils/shutdown';

const exit = jest.spyOn(process, 'exit');
let handlers: Record<string, () => void>;

beforeEach(() => {
  jest.useFakeTimers();
  handlers = {};
  jest.spyOn(process, 'once').mockImplementation((signal, handler) => {
    handlers[String(signal)] = handler as () => void;
    return process;
  });
  exit.mockImplementation((() => undefined) as never);
  drainOnShutdown();
});

afterEach(() => {
  jest.useRealTimers();
});

it('listens for both stop signals', () => {
  expect(Object.keys(handlers)).toEqual(['SIGTERM', 'SIGINT']);
});

it('waits for the jobs in flight before exiting', async () => {
  let finish: () => void = () => undefined;
  closeWorkers.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));

  handlers.SIGTERM();
  await jest.advanceTimersByTimeAsync(1_000);
  expect(exit).not.toHaveBeenCalled();

  finish();
  await jest.advanceTimersByTimeAsync(0);
  expect(exit).toHaveBeenCalledWith(0);
  expect(warn).not.toHaveBeenCalled();
});

it('gives up on a job that outlasts the drain time, and says so', async () => {
  closeWorkers.mockReturnValue(new Promise<void>(() => undefined));

  handlers.SIGINT();
  await jest.advanceTimersByTimeAsync(DRAIN_MS);

  expect(warn).toHaveBeenCalledWith('shutdown', 'drain', expect.objectContaining({ signal: 'SIGINT' }));
  expect(exit).toHaveBeenCalledWith(0);
});

it('logs a failure to close and exits with it', async () => {
  const broken = new Error('redis gone');
  closeWorkers.mockRejectedValue(broken);

  handlers.SIGTERM();
  await jest.advanceTimersByTimeAsync(0);

  expect(error).toHaveBeenCalledWith('shutdown', 'drain', { error: broken, signal: 'SIGTERM' });
  expect(exit).toHaveBeenCalledWith(1);
});
