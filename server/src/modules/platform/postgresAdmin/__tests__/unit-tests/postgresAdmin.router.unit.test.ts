/** The download of a backup: who gets it, and that one cut short never looks whole. */
import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { PassThrough } from 'node:stream';
import express from 'express';
import request from 'supertest';
import { startClusterJob } from '@utils/clusterJob';
import { POSTGRES_BACKUPS_PATH, buildPostgresBackupRouter, downloadPath } from '../../postgresAdmin.router';
import { startPostgresBackupScheduler } from '../../postgresAdmin.scheduler';
import { postgresAdminService as service } from '../../postgresAdmin.service';

jest.mock('node:child_process', () => ({ ...jest.requireActual('node:child_process'), spawn: jest.fn() }));
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../postgresAdmin.service', () => ({ postgresAdminService: { backup: jest.fn(), runIfDue: jest.fn() } }));

const NAME = 'finance_x-20261228T204500Z.dump';
const app = express().use(POSTGRES_BACKUPS_PATH, buildPostgresBackupRouter());
const reading = () => {
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), kill: jest.fn() });
  (spawn as jest.Mock).mockReturnValue(child);
  return child;
};

beforeEach(() => {
  process.env.POSTGRES_URL = 'postgres://app:x@the-database:5432/finance_x';
  (service.backup as jest.Mock).mockResolvedValue({ name: NAME, sizeBytes: 5 });
});
afterAll(() => delete process.env.POSTGRES_URL);

it('hands over the file whole, to be kept by nobody on the way', async () => {
  const child = reading();
  child.stdout.on('end', () => child.emit('exit', 0)).end('12345');
  const answer = await request(app).get(downloadPath(NAME)).buffer(true);
  expect(answer.status).toBe(200);
  expect(answer.headers).toMatchObject({ 'content-length': '5', 'cache-control': 'no-store, max-age=0', 'content-disposition': expect.stringContaining(NAME) });
  expect(answer.body.toString()).toBe('12345');
  expect(spawn).toHaveBeenCalledWith('docker', ['exec', 'the-database', 'cat', `/backups/${NAME}`], expect.anything());
  expect(child.kill).toHaveBeenCalled();
});

it.each([
  ['no link', () => '/postgres-backups/download'],
  ['a made up link', () => '/postgres-backups/download?token=a.b'],
  ['a link to what is gone', () => downloadPath(NAME)],
])('says the same of %s', async (_, path) => {
  (service.backup as jest.Mock).mockRejectedValue(new Error('gone'));
  const answer = await request(app).get(path());
  expect([answer.status, answer.text]).toEqual([404, 'Not found\n']);
});

it.each([
  ['cannot start', (child: EventEmitter) => child.emit('error', new Error('no docker'))],
  ['stops half way', (child: EventEmitter) => child.emit('exit', 1)],
])('breaks the download off when reading %s', async (_, fail) => {
  const child = reading();
  child.stdout.write('12');
  setTimeout(() => fail(child), 20);
  await expect(request(app).get(downloadPath(NAME)).buffer(true)).rejects.toThrow();
});

it('looks every minute whether a backup is owed', async () => {
  startPostgresBackupScheduler();
  const [[job]] = (startClusterJob as jest.Mock).mock.calls;
  expect(job).toMatchObject({ component: 'postgres-backup-scheduler', intervalMs: 60_000 });
  await job.run();
  expect(service.runIfDue).toHaveBeenCalledWith();
});
