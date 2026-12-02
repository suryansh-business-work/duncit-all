import { createHmac } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { logs } from '@observability/log';
import { buildRuntimeHealthRouter } from '../../runtimeHealth.router';
import { latestDeployment, recordDeployment } from '../../runtimeHealth.deployments';
import { deployReportToken, isDeployReportAuthorized } from '../../runtimeHealth.deployAuth';

jest.mock('../../runtimeHealth.deployments', () => ({ recordDeployment: jest.fn(), latestDeployment: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn() } } }));

const SECRET = 'test-jwt-secret';
const TOKEN = createHmac('sha256', SECRET).update('duncit-deploy-report-v1').digest('hex');
const ORIGINAL_SECRET = process.env.JWT_SECRET;

const VIEW = {
  id: 'd1',
  environment: 'staging',
  release: 'f3aac70ec',
  services: ['server', 'mweb'],
  status: 'HEALTHY',
  smokePassed: true,
  smokeSummary: 'all green',
  rolledBack: false,
  startedAt: '2026-12-02T10:00:00.000Z',
  finishedAt: '2026-12-02T10:05:00.000Z',
  runUrl: null,
};
const RECORD = {
  run_id: '12345',
  release: 'f3aac70ec',
  services: ['server', 'mweb'],
  status: 'HEALTHY',
  smoke_passed: true,
  smoke_summary: 'all green',
  rolled_back: false,
  run_url: 'https://github.com/o/r/actions/runs/12345',
  started_at: '2026-12-02T10:00:00.000Z',
  finished_at: '2026-12-02T10:05:00.000Z',
};
const BODY = { run_id: '12345', release: 'f3aac70ec', services: ['server', 'mweb'], status: 'HEALTHY', smoke_passed: true };

const app = () => express().use('/runtime-health', buildRuntimeHealthRouter());
const post = (body: unknown, auth: string | null = `Bearer ${TOKEN}`) => {
  const req = request(app()).post('/runtime-health/deployments');
  return (auth ? req.set('authorization', auth) : req).send(body as object);
};

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
  jest.mocked(recordDeployment).mockResolvedValue(VIEW);
  jest.mocked(latestDeployment).mockResolvedValue(RECORD);
});
afterAll(() => {
  process.env.JWT_SECRET = ORIGINAL_SECRET;
});

describe('the deploy token', () => {
  it('is HMAC-SHA256 of the label keyed by JWT_SECRET, the value deploy.yml derives with openssl', () => {
    expect(deployReportToken(SECRET)).toBe(TOKEN);
    expect(TOKEN).toMatch(/^[0-9a-f]{64}$/);
  });

  it.each([
    ['no header', undefined],
    ['another scheme', `Basic ${TOKEN}`],
    ['a wrong token of the same length', `Bearer ${'0'.repeat(64)}`],
    ['a truncated token', `Bearer ${TOKEN.slice(0, 20)}`],
  ])('refuses %s', (_label, header) => {
    expect(isDeployReportAuthorized(header)).toBe(false);
  });

  it('refuses everything when the server has no JWT_SECRET, even the dev fallback token', () => {
    delete process.env.JWT_SECRET;
    expect(isDeployReportAuthorized(`Bearer ${deployReportToken('dev-secret')}`)).toBe(false);
  });
});

describe('POST /runtime-health/deployments', () => {
  it.each([
    ['missing', null],
    ['wrong', 'Bearer nope'],
  ])('answers 401 with the token %s and records nothing', async (_label, auth) => {
    const res = await post(BODY, auth);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ ok: false, error: 'UNAUTHORIZED' });
    expect(recordDeployment).not.toHaveBeenCalled();
  });

  it('records a valid report and logs it as info', async () => {
    const res = await post(BODY);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, deployment: VIEW });
    expect(recordDeployment).toHaveBeenCalledWith({ ...BODY });
    expect(logs.server.info).toHaveBeenCalledWith('runtimeHealth', 'deployment', {
      run_id: '12345',
      release: 'f3aac70ec',
      status: 'HEALTHY',
      services: 'server,mweb',
    });
  });

  it.each([
    ['FAILED', { ...VIEW, status: 'FAILED' }],
    ['a rollback', { ...VIEW, status: 'ROLLED_BACK', rolledBack: true }],
  ])('logs %s as a warning', async (_label, view) => {
    jest.mocked(recordDeployment).mockResolvedValue(view);
    await post({ ...BODY, status: view.status });
    expect(logs.server.warn).toHaveBeenCalledWith('runtimeHealth', 'deployment', expect.objectContaining({ status: view.status }));
  });

  it.each([
    ['an unknown status', { ...BODY, status: 'DONE' }],
    ['a release that is not a sha', { ...BODY, release: 'v1.2.3' }],
    ['an uppercase service name', { ...BODY, services: ['Server'] }],
    ['a service name with a slash', { ...BODY, services: ['../etc'] }],
    ['an over-long smoke summary', { ...BODY, smoke_summary: 'x'.repeat(2_001) }],
    ['an http run url', { ...BODY, run_url: 'http://github.com/run/1' }],
    ['a missing run id', { release: 'f3aac70ec', status: 'STARTED' }],
    ['an unknown field', { ...BODY, environment: 'production' }],
  ])('answers 400 for %s and records nothing', async (_label, body) => {
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ ok: false, error: 'INVALID_BODY', message: expect.any(String) });
    expect(recordDeployment).not.toHaveBeenCalled();
  });

  it('defaults services to an empty list', async () => {
    await post({ run_id: '1', release: 'abcdef1', status: 'STARTED' });
    expect(recordDeployment).toHaveBeenCalledWith({ run_id: '1', release: 'abcdef1', status: 'STARTED', services: [] });
  });
});

describe('GET /runtime-health/deployments/latest', () => {
  it('answers 401 without the token', async () => {
    const res = await request(app()).get('/runtime-health/deployments/latest');
    expect(res.status).toBe(401);
    expect(latestDeployment).not.toHaveBeenCalled();
  });

  it('returns the newest deployment as the bare snake_case record the promotion gate reads', async () => {
    const res = await request(app()).get('/runtime-health/deployments/latest').set('authorization', `Bearer ${TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(RECORD);
  });

  it('answers 404 when no run has reported yet', async () => {
    jest.mocked(latestDeployment).mockResolvedValue(null);
    const res = await request(app()).get('/runtime-health/deployments/latest').set('authorization', `Bearer ${TOKEN}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ ok: false, error: 'NOT_FOUND' });
  });
});
