/**
 * Readiness report for `GET /health/ready` — "can this container take traffic
 * right now?", asked by the deploy workflow before it calls a release healthy.
 *
 * Unlike `GET /health` (cheap, synchronous, always 200) this one does real I/O
 * with short timeouts and answers 503 when a CRITICAL dependency is down:
 *
 *  - database (Mongo admin ping) — nothing works without it;
 *  - queue (the BullMQ Redis, when REDIS_QUEUE_URL is set) — jobs would be lost.
 *
 * The response cache and the socket server are reported but never fail the
 * check: a cache outage only costs speed, and socket.io is attached during
 * boot, before the port opens.
 *
 * The body carries states only — never a host, URL or credential.
 */
import type { RequestHandler } from 'express';
import type Redis from 'ioredis';
import mongoose from 'mongoose';
import { redisStatus } from '../config/redis';
import { queueProducerConnection } from '../config/queue';
import { socketServerReady } from '../realtime/io';
import { currentRelease } from './release';

export type ProbeState = 'ok' | 'fail';

export interface ReadinessReport {
  status: 'ready' | 'not_ready';
  release: string;
  timestamp: string;
  checks: {
    database: ProbeState;
    queue: ProbeState | 'off';
    cache: string;
    realtime: ProbeState;
  };
}

/** How long one dependency may take to answer before it counts as down. */
export const PROBE_TIMEOUT_MS = 1_500;

/** Settles with the probe's own outcome, or false once the timeout passes. */
function withinTimeout(probe: Promise<unknown>, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs);
    probe.then(
      () => {
        clearTimeout(timer);
        resolve(true);
      },
      () => {
        clearTimeout(timer);
        resolve(false);
      },
    );
  });
}

export async function probeDatabase(timeoutMs = PROBE_TIMEOUT_MS): Promise<ProbeState> {
  const db = mongoose.connection.readyState === 1 ? mongoose.connection.db : undefined;
  if (!db) return 'fail';
  return (await withinTimeout(db.admin().ping(), timeoutMs)) ? 'ok' : 'fail';
}

/**
 * True once the connection is ready, false when the timeout passes first. The
 * listener is always removed, so a Redis that stays down does not pile one up
 * per probe.
 */
function readyWithin(connection: Redis, timeoutMs: number): Promise<boolean> {
  if (connection.status === 'ready') return Promise.resolve(true);
  return new Promise((resolve) => {
    const finish = (ready: boolean) => {
      clearTimeout(timer);
      connection.off('ready', onReady);
      resolve(ready);
    };
    const onReady = () => finish(true);
    const timer = setTimeout(() => finish(false), timeoutMs);
    connection.on('ready', onReady);
  });
}

export async function probeQueue(timeoutMs = PROBE_TIMEOUT_MS): Promise<ProbeState | 'off'> {
  const connection = queueProducerConnection();
  if (!connection) return 'off';
  if (!(await readyWithin(connection, timeoutMs))) return 'fail';
  return (await withinTimeout(connection.ping(), timeoutMs)) ? 'ok' : 'fail';
}

export async function buildReadiness(timeoutMs = PROBE_TIMEOUT_MS): Promise<ReadinessReport> {
  const [database, queue] = await Promise.all([probeDatabase(timeoutMs), probeQueue(timeoutMs)]);
  const ready = database === 'ok' && queue !== 'fail';
  return {
    status: ready ? 'ready' : 'not_ready',
    release: currentRelease(),
    timestamp: new Date().toISOString(),
    checks: {
      database,
      queue,
      cache: redisStatus(),
      realtime: socketServerReady() ? 'ok' : 'fail',
    },
  };
}

export const readinessHandler: RequestHandler = async (_req, res) => {
  const report = await buildReadiness();
  res.status(report.status === 'ready' ? 200 : 503).json(report);
};
