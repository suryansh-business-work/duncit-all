/** The bridge's calls and the watch page's file, over HTTP: what is answered when a step goes wrong. */
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../device.service', () => ({ deviceService: { authenticate: jest.fn(), heard: jest.fn(), pair: jest.fn(), forget: jest.fn() }, gateReasons: jest.fn() }));
jest.mock('../../job.service', () => ({ completeJob: jest.fn(), failJob: jest.fn(), goneReason: jest.fn(), heldJob: jest.fn(), leaseNext: jest.fn(), openUpload: jest.fn(), reportProgress: jest.fn(), toolCall: jest.fn() }));
jest.mock('../../share.service', () => ({ watchLink: { verify: jest.fn() } }));
jest.mock('../../share.model', () => ({ VideoShareModel: { findOne: jest.fn() } }));
jest.mock('@modules/ai/reel/reel.export.model', () => ({ ReelExportModel: { findOne: jest.fn() } }));
jest.mock('@modules/ai/reel/reel.export.store', () => ({ exportFilePath: jest.fn() }));

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { GraphQLError } from 'graphql';
import request from 'supertest';
import { logs } from '@observability/log';
import { ReelExportModel } from '@modules/ai/reel/reel.export.model';
import { exportFilePath } from '@modules/ai/reel/reel.export.store';
import { deviceService, gateReasons } from '../../device.service';
import { completeJob, failJob, goneReason, heldJob, leaseNext, openUpload, reportProgress, toolCall } from '../../job.service';
import { VideoShareModel } from '../../share.model';
import { watchLink } from '../../share.service';
import { buildVideoGenRouter } from '../../watch.router';

const app = express().use('/video-gen', buildVideoGenRouter());
const DEVICE = { _id: 'd1', user_id: 'u1' };
const JOB = { _id: 'j1' };
const mocked = (fn: unknown) => fn as jest.Mock;
const post = (route: string, body: object = {}) => request(app).post(`/video-gen/bridge/${route}`).set('x-device-id', 'd1').set('authorization', 'Bearer  s3cret ').send(body);

beforeEach(() => {
  jest.resetAllMocks();
  mocked(deviceService.authenticate).mockResolvedValue(DEVICE);
  mocked(deviceService.heard).mockResolvedValue(DEVICE);
  mocked(gateReasons).mockReturnValue([]);
  mocked(heldJob).mockResolvedValue(JOB);
});

describe('a computer', () => {
  it('is known by its id and its secret', async () => {
    mocked(deviceService.forget).mockResolvedValue({ ok: true });
    expect((await post('unpair')).body).toEqual({ ok: true });
    expect(deviceService.authenticate).toHaveBeenCalledWith('d1', 's3cret');
    expect(deviceService.forget).toHaveBeenCalledWith(DEVICE);
  });

  it.each([
    ['no credential at all', (call: request.Test) => call],
    ['one that is not a bearer token', (call: request.Test) => call.set('authorization', 'Basic abc')],
  ])('that sends %s is told to pair again', async (_case, dress) => {
    mocked(deviceService.authenticate).mockResolvedValue(null);
    const res = await dress(request(app).post('/video-gen/bridge/jobs/j1/progress'));
    expect(res.status).toBe(401);
    expect(deviceService.authenticate).toHaveBeenCalledWith('', '');
    expect(heldJob).not.toHaveBeenCalled();
  });

  it('is told why a wrong code did not pair it, and paired by a right one', async () => {
    mocked(deviceService.pair).mockResolvedValueOnce(null).mockResolvedValueOnce({ device_id: 'd1', secret: 's' });
    expect((await post('pair', { code: 'x' })).status).toBe(404);
    expect((await post('pair', { code: 'y' })).body).toEqual({ device_id: 'd1', secret: 's' });
  });
});

describe('asking for work', () => {
  it('waits for a clip that comes a moment later', async () => {
    mocked(leaseNext).mockResolvedValueOnce(null).mockResolvedValue(JOB);
    mocked(toolCall).mockResolvedValue({ tool: 'render' });
    expect((await post('sync')).body).toEqual({ job: { tool: 'render' }, reasons: [] });
    expect(leaseNext).toHaveBeenCalledTimes(2);
  });

  it('is answered at once, with nothing, for a computer that is busy', async () => {
    expect((await post('sync', { busy: true })).body).toEqual({ job: null, reasons: [] });
    expect(leaseNext).not.toHaveBeenCalled();
  });

  it('is answered at once, with why, for one that cannot render', async () => {
    mocked(gateReasons).mockReturnValue(['LOW_VRAM']);
    expect((await post('sync')).body).toEqual({ job: null, reasons: ['LOW_VRAM'] });
    expect(leaseNext).not.toHaveBeenCalled();
  });

  it('hands nothing more to a computer that hung up while it waited', async () => {
    mocked(leaseNext).mockResolvedValue(null);
    await expect(post('sync').timeout(200)).rejects.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 1800));
    const looks = mocked(leaseNext).mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 1800));
    expect(mocked(leaseNext).mock.calls).toHaveLength(looks);
  });
});

describe('a step on a clip', () => {
  it.each([
    ['progress', reportProgress, [JOB, { file_name: 'a.mp4' }]],
    ['upload', openUpload, [JOB, 'a.mp4']],
    ['complete', completeJob, [JOB, DEVICE, { file_name: 'a.mp4' }]],
    ['fail', failJob, [JOB, { file_name: 'a.mp4' }]],
  ])('%s is done for the computer that holds it, and says ok when it has nothing to add', async (step, done, args) => {
    const res = await post(`jobs/j1/${step}`, { file_name: 'a.mp4' });
    expect([res.status, res.body]).toEqual([200, { ok: true }]);
    expect(done).toHaveBeenCalledWith(...args);
    expect(heldJob).toHaveBeenCalledWith(DEVICE, 'j1');
  });

  it.each([
    ['CANCELLED', true],
    ['REQUEUED', false],
  ])('on one that is gone (%s) says whether to stop it', async (reason, cancel) => {
    mocked(heldJob).mockResolvedValue(null);
    mocked(goneReason).mockResolvedValue(reason);
    const res = await post('jobs/j1/progress');
    expect([res.status, res.body]).toEqual([410, expect.objectContaining({ reason, cancel })]);
    expect(reportProgress).not.toHaveBeenCalled();
  });

  it('that is refused answers the reason, with its code or a plain one', async () => {
    mocked(completeJob).mockRejectedValueOnce(new GraphQLError('No clip arrived.', { extensions: { code: 'BAD_USER_INPUT' } }));
    expect((await post('jobs/j1/complete')).body).toEqual({ message: 'No clip arrived.', code: 'BAD_USER_INPUT' });
    mocked(completeJob).mockRejectedValueOnce(new GraphQLError('No.', { extensions: { code: undefined } }));
    const res = await post('jobs/j1/complete');
    expect([res.status, res.body.code]).toEqual([400, 'BAD_REQUEST']);
  });

  it('that breaks is logged, and the bridge is told to try again without being told why', async () => {
    mocked(failJob).mockRejectedValue(new Error('mongodb://user:secret@host is down'));
    const res = await post('jobs/j1/fail');
    expect(res.status).toBe(500);
    expect(res.text).not.toContain('secret');
    expect(logs.server.error).toHaveBeenCalledWith('video-gen', 'bridge.fail', { error: expect.any(Error) });
  });
});

describe('the watch page’s video', () => {
  let dir: string;
  const shareIs = (doc: object | null) => mocked(VideoShareModel.findOne).mockReturnValue({ select: async () => doc });
  const exportIs = (doc: object | null) => mocked(ReelExportModel.findOne).mockReturnValue({ select: async () => doc });
  const watch = () => request(app).get('/video-gen/watch/token');

  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'watch-'));
    await fs.writeFile(path.join(dir, 'a.mp4'), '0123456789');
  });
  afterAll(() => fs.rm(dir, { recursive: true, force: true }));
  beforeEach(() => {
    mocked(watchLink.verify).mockReturnValue('share-1');
    shareIs({ export_id: 'e1' });
    exportIs({ stored_name: 'a.mp4', mime_type: 'video/mp4' });
    mocked(exportFilePath).mockReturnValue(path.join(dir, 'a.mp4'));
  });

  it('is sent whole, or the part a phone asks for, and never cached', async () => {
    const whole = await watch();
    expect([whole.status, whole.headers['content-type'], whole.headers['cache-control']]).toEqual([200, 'video/mp4', 'private, no-store']);
    const part = await watch().set('range', 'bytes=2-4');
    expect([part.status, part.body.toString()]).toEqual([206, '234']);
    expect(VideoShareModel.findOne).toHaveBeenCalledWith({ _id: 'share-1', visibility: 'PUBLIC' });
  });

  it.each([
    ['the link is wrong or old', () => mocked(watchLink.verify).mockReturnValue(null)],
    ['it is not public any more', () => shareIs(null)],
    ['its export is not ready', () => exportIs(null)],
    ['its export has no file', () => exportIs({ stored_name: '', mime_type: 'video/mp4' })],
    ['its file’s name is not one of ours', () => mocked(exportFilePath).mockReturnValue(null)],
  ])('is not found when %s', async (_case, arrange) => {
    arrange();
    expect((await watch()).status).toBe(404);
    expect(logs.server.warn).not.toHaveBeenCalled();
  });

  it('is not found, and logged, when its file is gone from the disk', async () => {
    mocked(exportFilePath).mockReturnValue(path.join(dir, 'gone.mp4'));
    expect((await watch()).status).toBe(404);
    expect(logs.server.warn).toHaveBeenCalledWith('video-gen', 'watch', expect.objectContaining({ share_id: 'share-1' }));
  });

  it('is not found, and logged, when the database cannot be read', async () => {
    mocked(VideoShareModel.findOne).mockReturnValue({ select: () => Promise.reject(new Error('down')) });
    const res = await watch();
    expect([res.status, res.text]).toEqual([404, 'Not found\n']);
    expect(logs.server.error).toHaveBeenCalledWith('video-gen', 'watch', { error: expect.any(Error) });
  });
});
