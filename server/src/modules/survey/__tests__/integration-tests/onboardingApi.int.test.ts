/**
 * The public Onboarding REST API, end to end over HTTP: the key and its scope,
 * the integration's own switch and per-minute limit, every catalogued endpoint
 * answering from the shared engine, errors mapped to HTTP codes, and the
 * Integration Logs row each request leaves — masked.
 */
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@modules/platform/otp/otp.delivery', () => ({ deliverOtp: jest.fn() }));
jest.mock('@modules/platform/e2eRun/e2eRun.codes', () => ({ E2E_HELD_REASON: 'held', holdRunAccountCode: jest.fn() }));
jest.mock('@modules/access/commPreference/commPreference.service', () => ({ commPreferenceService: { allowedPhoneMediums: jest.fn() } }));
jest.mock('@modules/platform/msg91/msg91.gateway', () => ({ msg91VerifyOtp: jest.fn(), runtimeMsg91Credentials: jest.fn() }));
jest.mock('@modules/platform/captcha/captcha.service', () => ({ assertCaptcha: jest.fn() }));
jest.mock('@services/notify/notify.service', () => {
  const mocked = {
    notifyEvent: jest.fn().mockResolvedValue({ wa: { ok: true }, mail: { ok: true } }),
    notifyEach: jest.fn().mockResolvedValue([]),
  };
  // The fire-and-forget door sends the same event, so one mock records both.
  return { ...mocked, notifyLater: mocked.notifyEvent };
});
jest.mock('@modules/platform/whatsapp/whatsapp.service', () => ({ whatsappService: { send: jest.fn().mockResolvedValue({ ok: true }) } }));
jest.mock('@services/email/email.service', () => {
  const actual = jest.requireActual('@services/email/email.service');
  return Object.fromEntries(Object.entries(actual).map(([k, v]) => [k, typeof v === 'function' ? jest.fn().mockResolvedValue({}) : v]));
});

import express from 'express';
import request from 'supertest';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { apiKeyService } from '@modules/platform/apiKey/apiKey.service';
import { apiKeyResolvers } from '@modules/platform/apiKey/apiKey.resolver';
import { ApiKeyModel, DEFAULT_API_KEY_SCOPES } from '@modules/platform/apiKey/apiKey.model';
import { deliverOtp } from '@modules/platform/otp/otp.delivery';
import { holdRunAccountCode } from '@modules/platform/e2eRun/e2eRun.codes';
import { commPreferenceService } from '@modules/access/commPreference/commPreference.service';
import { runtimeMsg91Credentials } from '@modules/platform/msg91/msg91.gateway';
import type { GraphQLContext } from '@context';
import { buildOnboardingApiRouter, withinRateLimit } from '../../integration/onboardingApi.router';
import { onboardingEngine } from '../../integration/onboardingEngine';
import { ONBOARDING_SCOPES } from '../../integration/onboardingIntegration.constants';
import { OnboardingIntegrationLogModel, OnboardingIntegrationModel, OnboardingRateWindowModel, OnboardingSlotLockModel } from '../../integration/onboardingIntegration.model';

const app = express();
app.use('/onboarding-api/v1', buildOnboardingApiRouter());
const BASE = '/onboarding-api/v1';
const owner = new Types.ObjectId().toString();
const deliver = deliverOtp as jest.Mock;
const lastCode = () => deliver.mock.calls.at(-1)?.[0].code as string;

jest.setTimeout(60_000);

/** A partner key with these scopes, behind an Onboarding API client row. */
async function client(scopes: readonly string[] = ONBOARDING_SCOPES, over: Record<string, unknown> = {}) {
  const { raw_key, pub } = await apiKeyService.create(owner, 'Partner', scopes);
  const integration = await OnboardingIntegrationModel.create({
    key: `API_${pub.id.slice(-6)}`,
    kind: 'API_CLIENT',
    name: 'Partner',
    scopes,
    api_key_id: new Types.ObjectId(pub.id),
    ...over,
  });
  return { key: raw_key, integration };
}

const get = (path: string, key?: string) => {
  const req = request(app).get(`${BASE}${path}`);
  return key ? req.set('x-api-key', key) : req;
};
const post = (path: string, key: string, body: Record<string, unknown>) => request(app).post(`${BASE}${path}`).set('x-api-key', key).send(body);

/** The router answers first and writes its log row right after: wait for the rows. */
async function loggedRows(filter: Record<string, unknown>, count: number) {
  let rows = await OnboardingIntegrationLogModel.find(filter).lean();
  for (let tries = 0; rows.length < count && tries < 50; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    rows = await OnboardingIntegrationLogModel.find(filter).lean();
  }
  return rows;
}

beforeAll(async () => {
  await Promise.all([OnboardingSlotLockModel.createIndexes(), OnboardingRateWindowModel.createIndexes()]);
});

beforeEach(() => {
  jest.clearAllMocks();
  (holdRunAccountCode as jest.Mock).mockResolvedValue(false);
  deliver.mockImplementation(({ medium }: { medium: string }) => Promise.resolve({ medium, status: 'SENT', reason: '' }));
  (commPreferenceService.allowedPhoneMediums as jest.Mock).mockImplementation((_n: string, m: string[]) => Promise.resolve(m));
  (runtimeMsg91Credentials as jest.Mock).mockResolvedValue(null);
});

describe('who may call', () => {
  it('serves an open index of the endpoints', async () => {
    const res = await get('/').expect(200);
    expect(res.body).toMatchObject({ name: 'Duncit Onboarding API', version: 'v1' });
    expect(res.body.endpoints).toContain('GET /dates');
    expect(res.body.endpoints).toContain('POST /meetings');
  });

  it('refuses a missing or unknown key with 401', async () => {
    await get('/types').expect(401, { error: 'invalid_api_key' });
    await get('/types', 'dk_live_nope').expect(401, { error: 'invalid_api_key' });
  });

  it('refuses a key without the endpoint’s scope with 403', async () => {
    const { key } = await client(['onboarding:config:read']);
    await get('/types', key).expect(200);
    await get('/dates?kind=HOST', key).expect(403, { error: 'insufficient_scope' });
  });

  it('refuses every request of a switched-off integration, and stamps the failure', async () => {
    const { key, integration } = await client(ONBOARDING_SCOPES, { enabled: false });
    const res = await get('/types', key).expect(403);
    expect(res.body).toEqual({ error: 'integration_disabled' });
    const row = await OnboardingIntegrationModel.findById(integration._id).lean();
    expect(row).toMatchObject({ last_error: 'Integration switched off', last_failure_at: expect.any(Date) });
  });

  it('holds an integration to its own per-minute limit', async () => {
    const { key } = await client(ONBOARDING_SCOPES, { rate_limit_per_minute: 1 });
    await get('/types', key).expect(200);
    const second = await get('/types', key).expect(429);
    expect(second.body).toEqual({ error: 'rate_limited' });
    expect(second.headers['retry-after']).toBe('60');
  });

  it('counts each integration in its own fixed one-minute window', async () => {
    const integration = { _id: new Types.ObjectId(), rate_limit_per_minute: 2 };
    const now = Date.UTC(2030, 0, 1, 10, 0, 5);
    expect(await withinRateLimit(integration, now)).toBe(true);
    expect(await withinRateLimit(integration, now)).toBe(true);
    expect(await withinRateLimit(integration, now)).toBe(false);
    expect(await withinRateLimit(integration, now + 60_000)).toBe(true);
  });

  it('serves a plain developer key that belongs to no onboarding integration', async () => {
    const { raw_key } = await apiKeyService.create(owner, 'Dev', ['onboarding:config:read']);
    await get('/types', raw_key).expect(200);
    const [log] = await loggedRows({ kind: 'API_REQUEST' }, 1);
    expect(log?.integration).toMatch(/^api_key:/);
  });
});

describe('the endpoints', () => {
  it('answers config and availability reads, with a correlation id and a success stamp', async () => {
    const { key, integration } = await client();
    const types = await get('/types', key).expect(200);
    expect(types.headers['x-correlation-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(types.body.types).toHaveLength(5);
    expect((await get('/categories', key).expect(200)).body).toEqual({ categories: [] });
    expect((await get('/survey?kind=VENUE', key).expect(200)).body).toHaveProperty('survey');
    expect((await get('/settings', key).expect(200)).body).toMatchObject({ availability: expect.any(Object), holidays: [] });
    const dates = (await get('/dates?kind=HOST', key).expect(200)).body.dates;
    expect(dates.length).toBeGreaterThan(0);
    const slots = (await get(`/slots?kind=HOST&date=${dates[0].date}`, key).expect(200)).body.slots;
    expect(slots).toHaveLength(dates[0].available_slots);
    expect((await OnboardingIntegrationModel.findById(integration._id).lean())?.last_success_at).toBeInstanceOf(Date);
  });

  it('runs the applicant journey: code, verify, book, status, reschedule, cancel', async () => {
    const { key } = await client();
    const email = 'asha@example.com';
    const prove = async () => {
      const sent = await post('/applicants/email-code', key, { name: 'Asha Rao', email }).expect(200);
      expect(sent.body).toMatchObject({ sent: true, test_code: null });
      return (await post('/applicants/email-code/verify', key, { email, code: lastCode() }).expect(200)).body.token as string;
    };

    // The journey books one slot and moves to another, so it needs a day with two left:
    // late in the day the first date can be down to a single slot.
    const dates = (await get('/dates?kind=CLUB_ADMIN', key)).body.dates as { date: string; available_slots: number }[];
    const day = dates.find((d) => d.available_slots >= 2)?.date;
    expect(day).toBeDefined();
    const slots = (await get(`/slots?kind=CLUB_ADMIN&date=${day}`, key)).body.slots;
    const booked = await post('/meetings', key, {
      kind: 'CLUB_ADMIN',
      email_token: await prove(),
      name: 'Asha Rao',
      phone_extension: '+91',
      phone_number: '9876543210',
      requested_at: slots[0].start_at,
    }).expect(200);
    expect(booked.body).toMatchObject({ booked_as: 'GUEST', status: { kind: 'CLUB_ADMIN', source: 'API', status: 'REQUESTED' } });

    // A status read checks the grant without spending it: the same grant then moves the meeting.
    const grant = await prove();
    const status = await post('/meetings/status', key, { email_token: grant }).expect(200);
    expect(status.body.applications).toHaveLength(1);

    const moved = await post('/meetings/reschedule', key, {
      email_token: grant,
      kind: 'CLUB_ADMIN',
      requested_at: slots[1].start_at,
      reason: 'A client visit landed on that hour',
    }).expect(200);
    expect(moved.body.status).toMatchObject({ reschedule_count: 1, slot_at: slots[1].start_at });

    const cancelled = await post('/meetings/cancel', key, { email_token: await prove(), kind: 'CLUB_ADMIN', reason: 'Plans changed this month' }).expect(200);
    expect(cancelled.body.status).toMatchObject({ status: 'CANCELLED' });
  });

  it('keeps the applicant’s email and code out of the request log', async () => {
    const { key } = await client();
    await post('/applicants/email-code', key, { name: 'Asha Rao', email: 'asha@example.com' }).expect(200);
    await post('/applicants/email-code/verify', key, { email: 'asha@example.com', code: lastCode() }).expect(200);
    const logs = await loggedRows({ kind: 'API_REQUEST' }, 2);
    const text = JSON.stringify(logs);
    expect(text).not.toContain('asha@example.com');
    expect(text).not.toContain(lastCode());
    expect(text).not.toMatch(/"token":"[^\\[]/);
    expect(logs.find((row) => row.event_type === 'POST /onboarding-api/v1/applicants/email-code')).toMatchObject({ status: 'SUCCESS', source: 'API' });
  });
});

describe('errors as HTTP', () => {
  it('maps bad input to 400, a missing meeting to 404, a taken slot to 409, with the correlation id', async () => {
    const { key } = await client();
    const bad = await get('/dates?kind=PIRATE', key).expect(400);
    expect(bad.body).toEqual({ error: expect.stringMatching(/^Pick one of/), correlation_id: bad.headers['x-correlation-id'] });

    jest.spyOn(onboardingEngine, 'cancel').mockRejectedValueOnce(new GraphQLError('gone', { extensions: { code: 'NOT_FOUND' } }));
    await post('/meetings/cancel', key, { email_token: 't', kind: 'HOST' }).expect(404);
    jest.spyOn(onboardingEngine, 'reschedule').mockRejectedValueOnce(new GraphQLError('taken', { extensions: { code: 'CONFLICT' } }));
    await post('/meetings/reschedule', key, { email_token: 't', kind: 'HOST', requested_at: 'x' }).expect(409);

    const failed = await loggedRows({ kind: 'API_REQUEST', status: 'FAILED' }, 3);
    expect(failed.map((row) => row.summary).sort()).toEqual(['HTTP 400', 'HTTP 404', 'HTTP 409']);
  });

  it('still answers when the integration’s health stamp cannot be written', async () => {
    const { key } = await client();
    const spy = jest.spyOn(OnboardingIntegrationModel, 'updateOne').mockImplementationOnce((() => Promise.reject(new Error('write conflict'))) as never);
    await get('/types', key).expect(200);
    expect(logs.server.warn).toHaveBeenCalledWith('onboarding-api', 'stamp', expect.objectContaining({ error: expect.any(Error) }));
    spy.mockRestore();
  });

  it('answers an unexpected crash as 500 without its details, and an unknown code as 400', async () => {
    const { key } = await client();
    jest.spyOn(onboardingEngine, 'settings').mockRejectedValueOnce(new Error('mongo exploded at 10.0.0.1'));
    const crash = await get('/settings', key).expect(500);
    expect(crash.body.error).toBe('internal_error');
    jest.spyOn(onboardingEngine, 'settings').mockRejectedValueOnce(new GraphQLError('odd', { extensions: { code: 'SOMETHING_NEW' } }));
    await get('/settings', key).expect(400);
  });
});

describe('developer keys with onboarding scopes', () => {
  const as = (roles: string[]) => ({ user: { id: owner, roles } }) as unknown as GraphQLContext;

  it('mints a key with only the picked scopes, refuses an unknown one and defaults to the venue scopes', async () => {
    const picked = await apiKeyService.create(owner, 'Partner', ['onboarding:availability:read', 'onboarding:availability:read']);
    expect(picked.pub.scopes).toEqual(['onboarding:availability:read']);
    await expect(apiKeyService.create(owner, 'Bad', ['onboarding:everything'])).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    const plain = await apiKeyService.create(owner, 'Venue', null);
    expect(plain.pub.scopes).toEqual([...DEFAULT_API_KEY_SCOPES]);
    expect(await ApiKeyModel.countDocuments()).toBe(2);
  });

  it('lists every scope a key may carry to the key managers only', async () => {
    const scopes = apiKeyResolvers.Query.apiKeyScopes(null, null, as(['DEVELOPERS_MANAGER']));
    expect(scopes).toEqual(expect.arrayContaining([...DEFAULT_API_KEY_SCOPES, ...ONBOARDING_SCOPES]));
    expect(() => apiKeyResolvers.Query.apiKeyScopes(null, null, as(['USER']))).toThrow();
  });

  it('passes the picked scopes through createApiKey', async () => {
    const created = await apiKeyResolvers.Mutation.createApiKey(null, { name: 'Bot', scopes: ['onboarding:config:read'] }, as(['TECH_MANAGER']));
    expect(created.api_key.scopes).toEqual(['onboarding:config:read']);
    expect(created.raw_key).toMatch(/^dk_live_/);
  });
});
