import express from 'express';
import request from 'supertest';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { runnerComplete, runnerExport, runnerFail, runnerJob, runnerProgress, runnerUpload } from '../../reel.export.cloud';
import { buildReelRenderRouter } from '../../reel.export.router';

jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../reel.export.cloud', () => ({
  runnerExport: jest.fn(),
  runnerJob: jest.fn(),
  runnerProgress: jest.fn(),
  runnerUpload: jest.fn(),
  runnerComplete: jest.fn(),
  runnerFail: jest.fn(),
}));

const mockExport = runnerExport as jest.Mock;
const mockJob = runnerJob as jest.Mock;
const mockProgress = runnerProgress as jest.Mock;
const mockUpload = runnerUpload as jest.Mock;
const mockComplete = runnerComplete as jest.Mock;
const mockFail = runnerFail as jest.Mock;
const mockError = logs.server.error as jest.Mock;

const app = express().use('/render', buildReelRenderRouter());
const DOC = { _id: 'e1', status: 'RENDERING' };
const AUTH = 'Bearer secret-token';

beforeEach(() => {
  jest.clearAllMocks();
  mockExport.mockResolvedValue(DOC);
});

describe('the cloud renderer’s routes', () => {
  it('answers the same 404 to a missing or wrong token, without running the step', async () => {
    mockExport.mockResolvedValue(null);
    const res = await request(app).get('/render/e1/job');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'No export is waiting for this runner.' });
    expect(mockExport).toHaveBeenCalledWith('e1', '');
    expect(mockJob).not.toHaveBeenCalled();
  });

  it('reads the bearer token and hands back the job', async () => {
    mockJob.mockResolvedValue({ export_id: 'e1', file_name: 'jam.mp4' });
    const res = await request(app).get('/render/e1/job').set('Authorization', AUTH);
    expect(mockExport).toHaveBeenCalledWith('e1', 'secret-token');
    expect(mockJob).toHaveBeenCalledWith(DOC);
    expect(res.body).toEqual({ export_id: 'e1', file_name: 'jam.mp4' });
  });

  it('takes a token only as a Bearer credential', async () => {
    await request(app).get('/render/e1/job').set('Authorization', 'Basic secret-token');
    expect(mockExport).toHaveBeenCalledWith('e1', '');
  });

  it('passes the progress report through and answers ok', async () => {
    mockProgress.mockResolvedValue(undefined);
    const res = await request(app).post('/render/e1/progress').set('Authorization', AUTH).send({ progress: 0.4, run_url: 'https://github.com/x' });
    expect(mockProgress).toHaveBeenCalledWith(DOC, { progress: 0.4, run_url: 'https://github.com/x' });
    expect(res.body).toEqual({ ok: true });
  });

  it('asks for an upload of the size the runner names, and of no size when it names none', async () => {
    mockUpload.mockResolvedValue({ upload_url: 'https://api.test/upload', ticket: 't1' });
    const res = await request(app).post('/render/e1/upload').set('Authorization', AUTH).send({ size_bytes: 2048 });
    expect(mockUpload).toHaveBeenCalledWith(DOC, 2048);
    expect(res.body).toEqual({ upload_url: 'https://api.test/upload', ticket: 't1' });
    await request(app).post('/render/e1/upload').set('Authorization', AUTH).send({ size_bytes: '2048' });
    expect(mockUpload).toHaveBeenLastCalledWith(DOC, Number.NaN);
  });

  it('completes and fails the export it was given', async () => {
    mockComplete.mockResolvedValue({ id: 'e1', status: 'READY' });
    mockFail.mockResolvedValue(undefined);
    await expect(request(app).post('/render/e1/complete').set('Authorization', AUTH)).resolves.toMatchObject({ body: { id: 'e1', status: 'READY' } });
    await request(app).post('/render/e1/fail').set('Authorization', AUTH).send({ error: 'Chrome crashed' });
    expect(mockFail).toHaveBeenCalledWith(DOC, 'Chrome crashed', false);
  });

  it('flags a network failure only when the runner says so with a true', async () => {
    mockFail.mockResolvedValue(undefined);
    await request(app).post('/render/e1/fail').set('Authorization', AUTH).send({ error: 'fetch failed', network: true });
    expect(mockFail).toHaveBeenLastCalledWith(DOC, 'fetch failed', true);
    await request(app).post('/render/e1/fail').set('Authorization', AUTH).send({ error: 'x', network: 'yes' });
    expect(mockFail).toHaveBeenLastCalledWith(DOC, 'x', false);
  });

  it('reads a body that is not JSON as empty', async () => {
    mockFail.mockResolvedValue(undefined);
    await request(app).post('/render/e1/fail').set('Authorization', AUTH).set('Content-Type', 'text/plain').send('oops');
    expect(mockFail).toHaveBeenCalledWith(DOC, undefined, false);
  });

  it('answers a refusal as a 400 with its reason and code, unlogged', async () => {
    mockUpload.mockRejectedValue(new GraphQLError('The server is low on storage.', { extensions: { code: 'STORAGE_FULL' } }));
    const res = await request(app).post('/render/e1/upload').set('Authorization', AUTH).send({ size_bytes: 10 });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'The server is low on storage.', code: 'STORAGE_FULL' });
    expect(mockError).not.toHaveBeenCalled();
  });

  it('names a refusal with no code a bad request', async () => {
    mockComplete.mockRejectedValue(new GraphQLError('Nope'));
    const res = await request(app).post('/render/e1/complete').set('Authorization', AUTH);
    expect(res.body).toEqual({ message: 'Nope', code: 'BAD_REQUEST' });
  });

  it('reads the first id when the path parameter arrives repeated', async () => {
    type Handle = (req: unknown, res: unknown) => void;
    const stack = buildReelRenderRouter().stack as Array<{ route?: { path: string; stack: Array<{ handle: Handle }> } }>;
    const handle = stack.find((layer) => layer.route?.path === '/:id/job')?.route?.stack[0].handle;
    const res = { status: jest.fn(), json: jest.fn() };
    res.status.mockReturnValue(res);
    mockJob.mockResolvedValue({ ok: 1 });
    handle?.({ params: { id: ['e1', 'e2'] }, get: () => AUTH, body: undefined }, res);
    await new Promise((resolve) => setImmediate(resolve));
    expect(mockExport).toHaveBeenCalledWith('e1', 'secret-token');
    expect(res.json).toHaveBeenCalledWith({ ok: 1 });
  });

  it('logs anything else and answers a plain 500', async () => {
    mockJob.mockRejectedValue(new Error('database down'));
    const res = await request(app).get('/render/e1/job').set('Authorization', AUTH);
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'The server could not finish that step.' });
    expect(mockError).toHaveBeenCalledWith('reel', 'render.job', { error: expect.any(Error) });
  });
});
