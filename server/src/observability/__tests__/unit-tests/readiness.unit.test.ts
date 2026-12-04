import { EventEmitter } from 'node:events';
import express from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { redisStatus } from '../../../config/redis';
import { queueProducerConnection } from '../../../config/queue';
import { socketServerReady } from '../../../realtime/io';
import { buildReadiness, probeDatabase, probeQueue, readinessHandler } from '../../readiness';

jest.mock('../../../config/redis', () => ({ redisStatus: jest.fn() }));
jest.mock('../../../config/queue', () => ({ queueProducerConnection: jest.fn() }));
jest.mock('../../../realtime/io', () => ({ socketServerReady: jest.fn() }));

/** A stand-in ioredis connection: a status, a ping, and the 'ready' event. */
class FakeRedis extends EventEmitter {
  constructor(
    public status: string,
    public ping: jest.Mock = jest.fn().mockResolvedValue('PONG'),
  ) {
    super();
  }
}

const ping = jest.fn();
function setDatabase(readyState: number, db: unknown = { admin: () => ({ ping }) }) {
  Object.defineProperty(mongoose.connection, 'readyState', { value: readyState, configurable: true });
  Object.defineProperty(mongoose.connection, 'db', { value: db, configurable: true });
}

const never = () => new Promise(() => undefined);

beforeEach(() => {
  ping.mockResolvedValue({ ok: 1 });
  setDatabase(1);
  jest.mocked(queueProducerConnection).mockReturnValue(null);
  jest.mocked(redisStatus).mockReturnValue('connected');
  jest.mocked(socketServerReady).mockReturnValue(true);
});

describe('probeDatabase', () => {
  it('is ok when the admin ping answers', async () => {
    await expect(probeDatabase()).resolves.toBe('ok');
    expect(ping).toHaveBeenCalledTimes(1);
  });

  it('fails without pinging while the connection is not open', async () => {
    setDatabase(2);
    await expect(probeDatabase()).resolves.toBe('fail');
    expect(ping).not.toHaveBeenCalled();
  });

  it('fails when the connection is open but has no database handle', async () => {
    setDatabase(1, null);
    await expect(probeDatabase()).resolves.toBe('fail');
  });

  it('fails when the ping rejects', async () => {
    ping.mockRejectedValue(new Error('not primary'));
    await expect(probeDatabase()).resolves.toBe('fail');
  });

  it('fails when the ping does not answer within the timeout', async () => {
    ping.mockImplementation(never);
    await expect(probeDatabase(20)).resolves.toBe('fail');
  });
});

describe('probeQueue', () => {
  it('is off when no queue Redis is configured', async () => {
    await expect(probeQueue()).resolves.toBe('off');
  });

  it('is ok when a ready connection answers PING', async () => {
    const redis = new FakeRedis('ready');
    jest.mocked(queueProducerConnection).mockReturnValue(redis as never);
    await expect(probeQueue()).resolves.toBe('ok');
    expect(redis.ping).toHaveBeenCalledTimes(1);
  });

  it('waits for a connecting connection to become ready, then pings', async () => {
    const redis = new FakeRedis('connecting');
    jest.mocked(queueProducerConnection).mockReturnValue(redis as never);
    const outcome = probeQueue(1_000);
    redis.status = 'ready';
    redis.emit('ready');
    await expect(outcome).resolves.toBe('ok');
    expect(redis.listenerCount('ready')).toBe(0);
  });

  it('fails without pinging when the connection never becomes ready, and leaves no listener behind', async () => {
    const redis = new FakeRedis('reconnecting');
    jest.mocked(queueProducerConnection).mockReturnValue(redis as never);
    await expect(probeQueue(20)).resolves.toBe('fail');
    expect(redis.ping).not.toHaveBeenCalled();
    expect(redis.listenerCount('ready')).toBe(0);
  });

  it('fails when the PING is refused', async () => {
    const redis = new FakeRedis('ready', jest.fn().mockRejectedValue(new Error('NOAUTH')));
    jest.mocked(queueProducerConnection).mockReturnValue(redis as never);
    await expect(probeQueue()).resolves.toBe('fail');
  });
});

describe('buildReadiness', () => {
  it('is ready with every dependency up, naming the release and no host', async () => {
    process.env.RELEASE_SHA = 'f3aac70ec';
    jest.mocked(queueProducerConnection).mockReturnValue(new FakeRedis('ready') as never);
    const report = await buildReadiness();
    expect(report).toEqual({
      status: 'ready',
      release: 'f3aac70ec',
      timestamp: expect.any(String),
      checks: { database: 'ok', queue: 'ok', cache: 'connected', realtime: 'ok' },
    });
    expect(JSON.stringify(report)).not.toMatch(/redis:\/\/|mongodb/);
    delete process.env.RELEASE_SHA;
  });

  it('stays ready without a queue configured, with the cache down, and before socket.io is attached', async () => {
    jest.mocked(redisStatus).mockReturnValue('disconnected');
    jest.mocked(socketServerReady).mockReturnValue(false);
    const report = await buildReadiness();
    expect(report.status).toBe('ready');
    expect(report.checks).toEqual({ database: 'ok', queue: 'off', cache: 'disconnected', realtime: 'fail' });
  });

  it('is not ready when the database is down', async () => {
    setDatabase(0);
    await expect(buildReadiness()).resolves.toMatchObject({ status: 'not_ready', checks: { database: 'fail' } });
  });

  it('is not ready when the configured queue Redis is down', async () => {
    jest.mocked(queueProducerConnection).mockReturnValue(new FakeRedis('ready', jest.fn().mockRejectedValue(new Error('down'))) as never);
    await expect(buildReadiness()).resolves.toMatchObject({ status: 'not_ready', checks: { database: 'ok', queue: 'fail' } });
  });
});

describe('GET /health/ready', () => {
  const app = () => express().get('/health/ready', readinessHandler);

  it('answers 200 when ready', async () => {
    const res = await request(app()).get('/health/ready');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ready');
  });

  it('answers 503 when a critical dependency is down', async () => {
    ping.mockRejectedValue(new Error('down'));
    const res = await request(app()).get('/health/ready');
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: 'not_ready', checks: { database: 'fail' } });
  });
});
