/**
 * The shared queue helpers: per-job options travel with the job that asked for
 * them, a worker that must not repeat a job says so, and with no queue Redis
 * nothing is queued.
 */
const addBulk = jest.fn().mockResolvedValue([]);
const setGlobalConcurrency = jest.fn().mockResolvedValue(undefined);
const Queue = jest.fn(() => ({ addBulk, setGlobalConcurrency, on: jest.fn() }));
const close = jest.fn().mockResolvedValue(undefined);
const Worker = jest.fn(() => ({ on: jest.fn(), close }));

jest.mock('bullmq', () => ({ Queue, Worker }));
jest.mock('ioredis', () => ({ __esModule: true, default: jest.fn(() => ({ status: 'ready', on: jest.fn() })) }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));

import { closeWorkers, enqueue, startWorker } from '@config/queue';

const URL_BEFORE = process.env.REDIS_QUEUE_URL;
const processor = async () => undefined;

afterAll(() => {
  if (URL_BEFORE === undefined) delete process.env.REDIS_QUEUE_URL;
  else process.env.REDIS_QUEUE_URL = URL_BEFORE;
});

describe('without REDIS_QUEUE_URL', () => {
  beforeAll(() => delete process.env.REDIS_QUEUE_URL);

  it('queues nothing and starts no worker', async () => {
    await expect(enqueue('q', [{ name: 'a', data: 1 }])).resolves.toBe(false);
    startWorker('q', processor);
    expect(addBulk).not.toHaveBeenCalled();
    expect(Worker).not.toHaveBeenCalled();
  });
});

describe('with a queue Redis', () => {
  beforeAll(() => {
    process.env.REDIS_QUEUE_URL = 'redis://queue:6379';
  });

  it('adds options only to the job that has them', async () => {
    await expect(
      enqueue('q', [
        { name: 'plain', data: 1 },
        { name: 'once', data: 2, opts: { attempts: 1 } },
      ])
    ).resolves.toBe(true);
    expect(addBulk).toHaveBeenCalledWith([
      { name: 'plain', data: 1 },
      { name: 'once', data: 2, opts: { attempts: 1 } },
    ]);
  });

  it('tells a worker not to pick a stalled job up again when asked to', () => {
    startWorker('once', processor, { maxStalledCount: 0 });
    expect(Worker).toHaveBeenCalledWith('once', processor, expect.objectContaining({ maxStalledCount: 0 }));
  });

  it('keeps BullMQ defaults and caps concurrency across processes when asked to', async () => {
    startWorker('capped', processor, { globalConcurrency: 2 });
    await new Promise((resolve) => setImmediate(resolve));
    const options = (Worker.mock.calls.at(-1) as unknown[])[2];
    expect(options).not.toHaveProperty('maxStalledCount');
    expect(setGlobalConcurrency).toHaveBeenCalledWith(2);
  });
});

it('closes every worker it started, once, even when one refuses', async () => {
  process.env.REDIS_QUEUE_URL = 'redis://queue:6379';
  close.mockClear();
  startWorker('a', processor);
  startWorker('b', processor);
  close.mockRejectedValueOnce(new Error('gone'));

  await expect(closeWorkers()).resolves.toBeUndefined();
  const closed = close.mock.calls.length;
  expect(closed).toBeGreaterThanOrEqual(2);

  await closeWorkers();
  expect(close).toHaveBeenCalledTimes(closed);
});
