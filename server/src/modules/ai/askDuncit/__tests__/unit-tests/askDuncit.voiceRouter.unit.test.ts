/**
 * Voice over HTTP: refused for whoever may not use the assistant, for a person
 * whose own voice is off, and past the per-minute limit.
 */
jest.mock('@context', () => ({ ...jest.requireActual('@context'), decodeAuthUser: jest.fn() }));
jest.mock('@modules/access/user/effective-roles', () => ({ effectiveRoleKeys: jest.fn() }));
jest.mock('@modules/platform/settings/featureFlag.gate', () => ({ ...jest.requireActual('@modules/platform/settings/featureFlag.gate'), isFeatureEnabled: jest.fn() }));
jest.mock('../../settings/askDuncitSettings.service', () => ({ askDuncitSettingsService: { get: jest.fn() } }));
jest.mock('../../users/askDuncitUser.service', () => ({ askDuncitUsers: { get: jest.fn() } }));
jest.mock('../../voice/askDuncit.voice', () => ({ ...jest.requireActual('../../voice/askDuncit.voice'), speak: jest.fn(), transcribe: jest.fn() }));

import express from 'express';
import request from 'supertest';
import { decodeAuthUser } from '@context';
import { effectiveRoleKeys } from '@modules/access/user/effective-roles';
import { isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { defaultRolePolicy } from '../../settings/askDuncitSettings.defaults';
import { askDuncitSettingsService } from '../../settings/askDuncitSettings.service';
import { NO_OVERRIDES } from '../../users/askDuncitUser.policy';
import { askDuncitUsers } from '../../users/askDuncitUser.service';
import { buildAskDuncitVoiceRouter } from '../../voice/askDuncit.voice.router';
import { speak, transcribe } from '../../voice/askDuncit.voice';

const decode = decodeAuthUser as unknown as jest.Mock;
const roles = effectiveRoleKeys as unknown as jest.Mock;
const flag = isFeatureEnabled as unknown as jest.Mock;
const access = askDuncitUsers.get as unknown as jest.Mock;
const settingsOf = askDuncitSettingsService.get as unknown as jest.Mock;
const say = speak as unknown as jest.Mock;
const hear = transcribe as unknown as jest.Mock;

const app = express();
app.use('/ask-duncit', buildAskDuncitVoiceRouter());
const speakCall = () => request(app).post('/ask-duncit/speak').send({ text: 'Namaste' });
const hearCall = (type: string, body: Buffer | string) => request(app).post('/ask-duncit/transcribe?language=hi').set('content-type', type).send(body);

/** A new person each time, so no test spends another's minute. */
let person = 0;
const settings = (over: Record<string, unknown> = {}) => ({
  enabled: true,
  kill_switch: false,
  features: { voice: true },
  roles: [defaultRolePolicy('MEMBER')],
  transcription_model: '',
  ...over,
});

beforeEach(() => {
  person += 1;
  decode.mockReturnValue({ id: `person-${person}`, roles: ['USER'] });
  roles.mockResolvedValue(['USER']);
  flag.mockResolvedValue(true);
  access.mockResolvedValue(null);
  settingsOf.mockResolvedValue(settings());
  say.mockReset().mockResolvedValue({ ok: true, value: Buffer.from('sound') });
  hear.mockReset().mockResolvedValue({ ok: true, value: 'Namaste' });
});

describe('who voice answers', () => {
  it('reads an answer aloud for a person with nothing set of their own', async () => {
    const res = await speakCall();
    expect(res.status).toBe(200);
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('refuses a person whose own voice is off', async () => {
    access.mockResolvedValue({ ...NO_OVERRIDES, disabled_features: ['voice'] });
    const res = await speakCall();
    expect([res.status, res.body]).toEqual([403, { error: 'VOICE_UNAVAILABLE' }]);
    expect(say).not.toHaveBeenCalled();
  });

  it('refuses a blocked person, and a paused one until the pause ends', async () => {
    access.mockResolvedValue({ ...NO_OVERRIDES, access: 'BLOCKED' });
    expect((await speakCall()).status).toBe(403);
    access.mockResolvedValue({ ...NO_OVERRIDES, suspended_until: new Date(Date.now() + 60_000) });
    expect((await speakCall()).status).toBe(403);
    access.mockResolvedValue({ ...NO_OVERRIDES, suspended_until: new Date(Date.now() - 1) });
    expect((await speakCall()).status).toBe(200);
  });

  it('refuses everybody while voice, the role or the flag is off, and a caller who is not signed in', async () => {
    settingsOf.mockResolvedValue(settings({ features: { voice: false } }));
    expect((await speakCall()).status).toBe(403);
    settingsOf.mockResolvedValue(settings({ roles: [] }));
    expect((await speakCall()).status).toBe(403);
    settingsOf.mockResolvedValue(settings());
    flag.mockResolvedValue(false);
    expect((await speakCall()).status).toBe(403);
    decode.mockReturnValue(null);
    const res = await speakCall();
    expect([res.status, res.body]).toEqual([401, { error: 'UNAUTHENTICATED' }]);
    expect(say).not.toHaveBeenCalled();
  });

  it('holds one person to a dozen calls a minute', async () => {
    for (let call = 0; call < 12; call += 1) {
      expect((await speakCall()).status).toBe(200);
    }
    const res = await speakCall();
    expect([res.status, res.body]).toEqual([429, { error: 'RATE_LIMIT' }]);
  });
});

describe('what voice takes', () => {
  it('hears raw audio and the base64 the native app sends, and nothing else', async () => {
    expect((await hearCall('audio/webm', Buffer.from('sound'))).body).toEqual({ text: 'Namaste' });
    expect(hear).toHaveBeenLastCalledWith(Buffer.from('sound'), 'audio/webm', { model: '', userId: `person-${person}`, language: 'hi' });
    const recording = { audio_base64: Buffer.from('sound').toString('base64'), mime: 'audio/mp4' };
    expect((await hearCall('application/json', JSON.stringify(recording))).body).toEqual({ text: 'Namaste' });
    const wrong = await hearCall('application/json', JSON.stringify({ ...recording, mime: 'text/plain' }));
    expect([wrong.status, wrong.body]).toEqual([415, { error: 'UNSUPPORTED_AUDIO' }]);
    expect(hear).toHaveBeenCalledTimes(2);
  });

  it('answers a refusal with its own status, and a fault of its own with 500', async () => {
    hear.mockResolvedValueOnce({ ok: false, code: 'EMPTY' });
    expect((await hearCall('audio/webm', Buffer.from('s'))).status).toBe(422);
    say.mockResolvedValueOnce({ ok: false, code: 'LIMIT_REACHED' });
    expect((await speakCall()).body).toEqual({ error: 'LIMIT_REACHED' });
    hear.mockRejectedValueOnce(new Error('down'));
    expect((await hearCall('audio/webm', Buffer.from('s'))).status).toBe(500);
    say.mockRejectedValueOnce(new Error('down'));
    expect((await speakCall()).body).toEqual({ error: 'INTERNAL' });
  });
});
