import { EventEmitter } from 'node:events';

const opened: Array<{ url: string; options: Record<string, unknown>; redis: EventEmitter & { status: string } }> = [];
jest.mock('ioredis', () => {
  const FakeConnection = function (this: unknown, url: string, options: Record<string, unknown>) {
    const redis = Object.assign(new EventEmitter(), { status: 'connecting' });
    opened.push({ url, options, redis });
    return redis;
  };
  return { __esModule: true, default: FakeConnection };
});

const saved = { ...process.env };
const load = (): typeof import('../../queue') => {
  let mod!: typeof import('../../queue');
  jest.isolateModules(() => {
    mod = require('../../queue');
  });
  return mod;
};

beforeEach(() => {
  opened.length = 0;
});
afterEach(() => {
  process.env = { ...saved };
});

describe('otpRedis', () => {
  it('is null, and opens nothing, where no queue Redis is configured', () => {
    delete process.env.REDIS_QUEUE_URL;
    expect(load().otpRedis()).toBeNull();
    expect(opened).toHaveLength(0);
  });

  it('opens one connection and hands it out only while it is ready', () => {
    process.env.REDIS_QUEUE_URL = 'redis://queue.test:6379';
    const { otpRedis } = load();

    expect(otpRedis()).toBeNull();
    expect(opened).toHaveLength(1);
    const { redis, url } = opened[0];
    expect(url).toBe('redis://queue.test:6379');

    redis.status = 'ready';
    expect(otpRedis()).toBe(redis);
    redis.status = 'reconnecting';
    expect(otpRedis()).toBeNull();
    expect(opened).toHaveLength(1);
  });

  it('fails a command fast, keeps reconnecting with a bounded pause, and survives a connection error', () => {
    process.env.REDIS_QUEUE_URL = 'redis://queue.test:6379';
    load().otpRedis();
    const { options, redis } = opened[0];
    expect(options).toMatchObject({ enableOfflineQueue: false, commandTimeout: 2_000, maxRetriesPerRequest: 1 });
    const pause = options.retryStrategy as (times: number) => number;
    expect(pause(1)).toBe(500);
    expect(pause(1_000)).toBe(10_000);
    // An 'error' with no listener would take the process down.
    expect(() => redis.emit('error', new Error('refused'))).not.toThrow();
  });
});
