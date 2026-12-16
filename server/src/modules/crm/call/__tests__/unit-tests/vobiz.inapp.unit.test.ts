/**
 * In-app calls: the log the client is handed, the answer URL's toll-fraud
 * guard (only the agent's own fresh log, the number stored on it, once), and
 * the short-lived calling token.
 */
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: { create: jest.fn(), claimInAppCall: jest.fn() },
}));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../call.socket', () => ({ emitCallStatus: jest.fn() }));
jest.mock('../../events/callEvent.service', () => ({ callEventService: { record: jest.fn() } }));
jest.mock('../../phone', () => ({
  defaultDialCode: jest.fn(async () => '+91'),
  isValidPhone: (n: string) => /^\+\d{10,15}$/.test(n),
  toE164: (n: string) => (n.startsWith('+') ? n : `+91${n}`),
}));
jest.mock('../../telephony/telephonyApp.model', () => ({ TelephonyAppModel: { findOne: jest.fn() } }));
jest.mock('../../vobiz/vobiz.config', () => ({ vobizCreds: jest.fn(), vobizCallSettings: jest.fn(), vobizAuth: jest.fn() }));
jest.mock('../../vobiz/vobiz.client', () => ({
  ...jest.requireActual('../../vobiz/vobiz.client'),
  vobizRequest: jest.fn(),
}));
jest.mock('../../vobiz/vobiz.calls', () => ({
  signedStreamUrl: (_base: string, id: string, kind: string) => `wss://x/vobiz/stream?token=${id}.${kind}`,
  vobizUrls: (base: string, id: string) => ({
    dial: `${base}/vobiz/dial/${id}`,
    dialEvent: `${base}/vobiz/dial-event/${id}`,
    notice: `${base}/vobiz/notice/${id}`,
    recording: `${base}/vobiz/recording/${id}`,
    recordAction: `${base}/vobiz/record-action/${id}`,
    streamStatus: `${base}/vobiz/stream-status/${id}`,
  }),
}));

import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { emitCallStatus } from '../../call.socket';
import { callEventService } from '../../events/callEvent.service';
import { TelephonyAppModel } from '../../telephony/telephonyApp.model';
import { vobizRequest } from '../../vobiz/vobiz.client';
import { vobizAuth, vobizCallSettings, vobizCreds } from '../../vobiz/vobiz.config';
import {
  IN_APP_CLAIM_WINDOW_MS,
  IN_APP_REFUSED,
  agentOfSipFrom,
  answerInApp,
  formField,
  isAppOriginated,
  startVobizInAppCall,
} from '../../vobiz/vobiz.inapp';
import { VOIP_TOKEN_TTL_SECONDS, crmCallsAppId, mintVoipToken } from '../../vobiz/vobiz.token';

const logs = communicationLogService as unknown as Record<string, jest.Mock>;
const apps = TelephonyAppModel as unknown as { findOne: jest.Mock };
const request = vobizRequest as jest.Mock;
const creds = vobizCreds as jest.Mock;
const auth = vobizAuth as jest.Mock;
const settings = vobizCallSettings as jest.Mock;
const emit = emitCallStatus as jest.Mock;
const event = callEventService.record as jest.Mock;

const AGENT = '65f00000000000000000aaaa';
const LOG = '65f0000000000000000000aa';
const CREDS = { authId: 'MA123', authToken: 't', apiBase: 'https://api.vobiz.ai', fromNumber: '+917965862957', baseUrl: 'https://s.test' };
const SETTINGS = { record: true, liveTranscription: true, notice: 'This call is recorded.' };
const target = { entity_type: 'VENUE_LEAD' as const, entity_id: '65f0000000000000000000bb', to: '9876543210', contact_name: 'Cafe', user_id: AGENT };

/** The app row the token and setup look for, as a `findOne().sort().select().lean()` chain. */
function appRow(row: { remote_app_id?: string | null } | null) {
  apps.findOne.mockReturnValue({ sort: () => ({ select: () => ({ lean: async () => row }) }) });
}

const sdkForm = (over: Record<string, unknown> = {}) => ({
  From: `sip:${AGENT}_MA123@registrar.vobiz.ai`,
  To: '9999999999',
  RouteType: 'sip',
  CallUUID: 'cu-1',
  'X-VH-LogId': LOG,
  ...over,
});

const claimed = { id: LOG, entity_type: 'VENUE_LEAD', entity_id: target.entity_id, contact_value: '+919876543210', contact_name: 'Cafe' };

beforeEach(() => {
  jest.clearAllMocks();
  creds.mockResolvedValue(CREDS);
  auth.mockResolvedValue({ authId: 'MA123', authToken: 't', apiBase: 'https://api.vobiz.ai' });
  settings.mockResolvedValue(SETTINGS);
  appRow({ remote_app_id: '12345678901234567' });
});

describe('recognising a browser or app call', () => {
  it('reads a header field whatever case Vobiz sends it in', () => {
    expect(formField({ 'x-vh-logid': ' abc ' }, 'X-VH-LogId')).toBe('abc');
    expect(formField({ 'X-VH-LOGID': 'def' }, 'X-VH-LogId')).toBe('def');
    expect(formField({ Other: 'x' }, 'X-VH-LogId')).toBe('');
    expect(formField({ 'X-VH-LogId': 42 }, 'X-VH-LogId')).toBe('');
  });

  it('treats a sip From or a sip route as app-originated, and a phone as not', () => {
    expect(isAppOriginated({ From: 'sip:a@registrar.vobiz.ai' })).toBe(true);
    expect(isAppOriginated({ From: 'SIP:a@x' })).toBe(true);
    expect(isAppOriginated({ From: '919876543210', RouteType: 'sip' })).toBe(true);
    expect(isAppOriginated({ From: '+919876543210', RouteType: 'pstn' })).toBe(false);
    expect(isAppOriginated({})).toBe(false);
  });

  it('names the CRM user only for a token identity of this account', () => {
    expect(agentOfSipFrom(`sip:${AGENT}_MA123@registrar.vobiz.ai`, 'MA123')).toBe(AGENT);
    expect(agentOfSipFrom(`${AGENT}_MA123`, 'MA123')).toBe(AGENT);
    // Another account's client, an endpoint user, a non-id prefix, no account configured.
    expect(agentOfSipFrom(`sip:${AGENT}_OTHER@registrar.vobiz.ai`, 'MA123')).toBeNull();
    expect(agentOfSipFrom('sip:duncit0123@registrar.vobiz.ai', 'MA123')).toBeNull();
    expect(agentOfSipFrom('sip:notanid_MA123@registrar.vobiz.ai', 'MA123')).toBeNull();
    expect(agentOfSipFrom(`sip:${AGENT}_@x`, '')).toBeNull();
  });
});

describe('startVobizInAppCall', () => {
  it('refuses when Vobiz is not configured', async () => {
    creds.mockResolvedValue(null);
    const res = await startVobizInAppCall(target);
    expect(res).toMatchObject({ ok: false, code: 'VOBIZ_NOT_CONFIGURED' });
    expect(logs.create).not.toHaveBeenCalled();
  });

  it('refuses until the CRM calls application is pushed to Vobiz', async () => {
    appRow(null);
    const res = await startVobizInAppCall(target);
    expect(res).toMatchObject({ ok: false, code: 'IN_APP_UNAVAILABLE' });
    expect(res.message).toContain('Vobiz apps');
  });

  it('refuses an invalid contact number without writing a log', async () => {
    const res = await startVobizInAppCall({ ...target, to: '12' });
    expect(res).toMatchObject({ ok: false, code: 'INVALID_CONTACT_NUMBER' });
    expect(logs.create).not.toHaveBeenCalled();
  });

  it('writes an IN_APP log for the agent and dials nothing', async () => {
    logs.create.mockResolvedValue({ id: LOG });
    const res = await startVobizInAppCall({ ...target, contact_name: null });
    expect(res).toMatchObject({ ok: true, log: { id: LOG }, code: null });
    expect(logs.create).toHaveBeenCalledWith(
      expect.objectContaining({
        contact_value: '+919876543210',
        contact_name: '',
        created_by: AGENT,
        status: 'INITIATED',
        provider_name: 'vobiz',
        metadata: expect.objectContaining({ bridge: 'IN_APP', provider: 'VOBIZ', a_leg: 'AGENT', answer_on_bridge: true, lead_number: '+919876543210' }),
      })
    );
    expect(request).not.toHaveBeenCalled();
  });
});

describe('answerInApp (the toll-fraud guard)', () => {
  it('dials the number stored on the claimed log, from the Vobiz caller ID, with notice, recording and transcript', async () => {
    logs.claimInAppCall.mockResolvedValue(claimed);
    const before = Date.now();
    const xml = await answerInApp(sdkForm({ To: '+15550000000' }), CREDS);
    const [logId, agent, uuid, since] = logs.claimInAppCall.mock.calls[0];
    expect([logId, agent, uuid]).toEqual([LOG, AGENT, 'cu-1']);
    expect(before - (since as Date).getTime()).toBeGreaterThanOrEqual(IN_APP_CLAIM_WINDOW_MS - 5);
    // The client's own To is never dialled.
    expect(xml).toContain('<Number>+919876543210</Number>');
    expect(xml).not.toContain('+15550000000');
    expect(xml).toContain('callerId="+917965862957"');
    expect(xml).toContain(`confirmSound="https://s.test/vobiz/notice/${LOG}"`);
    expect(xml).toContain('startOnDialAnswer="true"');
    expect(xml).toContain('<Stream');
    expect(emit).toHaveBeenCalledWith(AGENT, expect.objectContaining({ log_id: LOG, status: 'RINGING', call_phase: 'LEAD_RINGING', external_id: 'cu-1' }));
  });

  it('leaves out the notice, recording and transcript when both are switched off', async () => {
    settings.mockResolvedValue({ ...SETTINGS, record: false, liveTranscription: false });
    logs.claimInAppCall.mockResolvedValue(claimed);
    const xml = await answerInApp(sdkForm(), CREDS);
    expect(xml).toContain('<Number>+919876543210</Number>');
    expect(xml).not.toContain('confirmSound');
    expect(xml).not.toContain('<Record');
    expect(xml).not.toContain('<Stream');
  });

  it.each([
    ['no log header', { 'X-VH-LogId': undefined }],
    ['a log id that is not an id', { 'X-VH-LogId': 'abc' }],
    ['another account', { From: `sip:${AGENT}_OTHER@registrar.vobiz.ai` }],
    ['no CallUUID', { CallUUID: '' }],
  ])('refuses %s without touching any log', async (_name, over) => {
    const xml = await answerInApp(sdkForm(over), CREDS);
    expect(xml).toContain(IN_APP_REFUSED);
    expect(xml).toContain('<Hangup/>');
    expect(logs.claimInAppCall).not.toHaveBeenCalled();
  });

  it('refuses a log that is not a fresh unclaimed in-app log of this agent', async () => {
    logs.claimInAppCall.mockResolvedValue(null);
    const xml = await answerInApp(sdkForm(), CREDS);
    expect(xml).toContain(IN_APP_REFUSED);
    expect(xml).not.toContain('<Dial');
    expect(event).toHaveBeenCalledWith(expect.objectContaining({ log_id: LOG, level: 'WARN' }));
  });

  it('refuses a claimed log whose stored number is not dialable', async () => {
    logs.claimInAppCall.mockResolvedValue({ ...claimed, contact_value: 'n/a' });
    expect(await answerInApp(sdkForm(), CREDS)).toContain(IN_APP_REFUSED);
  });
});

describe('calling token', () => {
  it('finds the pushed CRM calls application, or none', async () => {
    expect(await crmCallsAppId()).toBe('12345678901234567');
    expect(apps.findOne).toHaveBeenCalledWith(expect.objectContaining({ provider: 'VOBIZ', purpose: 'crm_calls' }));
    appRow(null);
    expect(await crmCallsAppId()).toBeNull();
    appRow({ remote_app_id: null });
    expect(await crmCallsAppId()).toBeNull();
  });

  it('refuses without Vobiz credentials or without the application', async () => {
    auth.mockResolvedValueOnce(null);
    expect(await mintVoipToken(AGENT)).toMatchObject({ ok: false, code: 'VOBIZ_NOT_CONFIGURED', token: null });
    appRow(null);
    expect(await mintVoipToken(AGENT)).toMatchObject({ ok: false, code: 'IN_APP_UNAVAILABLE', token: null });
    expect(request).not.toHaveBeenCalled();
  });

  it('mints an outgoing-only token for the agent, bound to the CRM calls application', async () => {
    request.mockResolvedValue({ ok: true, status: 200, data: { token: 'jwt.abc' } });
    const now = new Date('2026-12-16T10:00:00Z');
    const res = await mintVoipToken(AGENT, now);
    const issued = Math.floor(now.getTime() / 1000);
    expect(res).toEqual({
      ok: true,
      token: 'jwt.abc',
      identity: `${AGENT}_MA123`,
      expires_at: new Date((issued + VOIP_TOKEN_TTL_SECONDS) * 1000).toISOString(),
      message: 'Ready',
      code: null,
    });
    const [, path, opts] = request.mock.calls[0];
    expect(path).toBe('/Account/MA123/JWT/Token/');
    expect(opts.json).toEqual({
      iss: 'MA123',
      sub: AGENT,
      nbf: issued - 60,
      exp: issued + VOIP_TOKEN_TTL_SECONDS,
      per: { voice: { incoming_allow: false, outgoing_allow: true } },
      app: '12345678901234567',
    });
  });

  it("passes on Vobiz's refusal, and treats an answer without a token as one", async () => {
    request.mockResolvedValueOnce({ ok: false, status: 401, data: { error: 'bad auth' } });
    expect(await mintVoipToken(AGENT)).toMatchObject({ ok: false, code: 'VOBIZ_REJECTED', message: expect.stringContaining('bad auth') });
    request.mockResolvedValueOnce({ ok: true, status: 200, data: {} });
    expect(await mintVoipToken(AGENT)).toMatchObject({ ok: false, code: 'VOBIZ_REJECTED' });
  });
});
