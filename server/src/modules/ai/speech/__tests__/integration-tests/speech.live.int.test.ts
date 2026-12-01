/**
 * Live testing over HTTP: who may, what reaches the model, and what every refusal
 * of the (pretend) container turns into.
 */
jest.mock('@context', () => ({ ...jest.requireActual('@context'), resolveAuthUser: jest.fn() }));

import express from 'express';
import request from 'supertest';
import { resolveAuthUser } from '@context';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { SpeechJobModel } from '../../job/transcriptionJob.model';
import { buildSpeechLiveRouter } from '../../live/speech.live.router';
import { LIVE_MAX_BYTES } from '../../live/speech.live';
import { SPEECH_SETTINGS_DEFAULTS } from '../../settings/speechSettings.defaults';
import { speechSettingsService } from '../../settings/speechSettings.service';
import { TranscriptModel } from '../../transcript/transcript.model';
import { KEY, startFakeWhisper, type FakeWhisper } from '../fakeWhisper';

const signedIn = resolveAuthUser as unknown as jest.Mock;
const app = express();
app.use('/speech', buildSpeechLiveRouter());

let fake: FakeWhisper;
/** A new person each time, so no test spends another's minute. */
let person = 0;

beforeAll(async () => {
  fake = await startFakeWhisper();
});
afterAll(() => fake.close());
beforeEach(async () => {
  person += 1;
  signedIn.mockReset().mockResolvedValue({ id: `tester-${person}`, roles: ['TECH_MANAGER'] });
  Object.assign(fake, { pieces: [], refuse: null });
  speechSettingsService.resetCache();
  await EnvEntryModel.create({ name: 'w', category: 'WHISPER', is_active: true, is_default: true, config: { enabled: true, base_url: fake.url, internal_api_key: KEY } });
});

const sound = Buffer.alloc(32_000);
const send = (model: string, body: Buffer | string = sound, type = 'application/octet-stream', query = '') =>
  request(app).post(`/speech/live/${model}${query}`).set('authorization', 'Bearer x').set('content-type', type).send(body);

describe('who may test', () => {
  it('only the people who run the engine, checked before anything is sent on', async () => {
    signedIn.mockResolvedValue(null);
    expect((await send('small')).status).toBe(401);
    for (const roles of [['USER'], ['AI_MANAGER'], ['SIMULATOR_USER']]) {
      signedIn.mockResolvedValue({ id: `tester-${person}`, roles });
      const res = await send('small');
      expect([res.status, res.body.error]).toEqual([403, 'FORBIDDEN']);
    }
    signedIn.mockResolvedValue({ id: `tester-${person}`, roles: ['SUPER_ADMIN'] });
    expect((await send('small')).status).toBe(200);
    expect(fake.pieces).toHaveLength(1);
  });

  it('a limit a minute, each person their own', async () => {
    const limited = () => Promise.all(Array.from({ length: 50 }, () => send('not-a-model')));
    for (let round = 0; round < 6; round += 1) expect((await limited()).every((res) => res.status === 400)).toBe(true);
    const res = await send('small');
    expect([res.status, res.body.error]).toEqual([429, 'RATE_LIMIT']);
    signedIn.mockResolvedValue({ id: `other-${person}`, roles: ['TECH_MANAGER'] });
    expect((await send('small')).status).toBe(200);
  });

  it('a check that breaks is an error, never a pass', async () => {
    signedIn.mockRejectedValue(new Error('database down'));
    expect((await send('small')).status).toBe(500);
    expect(fake.pieces).toHaveLength(0);
  });
});

describe('a piece of sound', () => {
  it('reaches the model asked for, whole, with the settings every recording is read with, and nothing is kept', async () => {
    const res = await send('large-v3', sound, 'application/octet-stream', '?language=Hinglish');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({ model: 'large-v3', run_ms: 300, segments: [{ text: 'Namaste ji' }] });
    expect(fake.pieces).toEqual([
      {
        model: 'large-v3',
        bytes: sound.length,
        options: { language: 'hinglish', word_timestamps: false, prompt: SPEECH_SETTINGS_DEFAULTS.vocabulary, candidate_languages: SPEECH_SETTINGS_DEFAULTS.candidate_languages },
      },
    ]);
    expect([await SpeechJobModel.countDocuments(), await TranscriptModel.countDocuments()]).toEqual([0, 0]);
  });

  it('has its language worked out when none is given', async () => {
    await send('tiny');
    expect(fake.pieces[0].options).toMatchObject({ language: 'auto' });
  });

  it('is refused when it is not what the model can take', async () => {
    const cases = [
      [await send('whisper-1'), 400, 'BAD_USER_INPUT'],
      [await send('small', sound, 'application/octet-stream', '?language=english please'), 400, 'BAD_USER_INPUT'],
      [await send('small', Buffer.alloc(0)), 415, 'UNSUPPORTED_MEDIA'],
      [await send('small', 'hello', 'text/plain'), 415, 'UNSUPPORTED_MEDIA'],
    ] as const;
    for (const [res, status, error] of cases) expect([res.status, res.body.error]).toEqual([status, error]);
    expect((await send('small', Buffer.alloc(LIVE_MAX_BYTES + 1))).status).toBe(413);
    expect(fake.pieces).toHaveLength(0);
  });
});

describe('when the engine cannot', () => {
  it.each([
    ['TEST_BUSY', 429, 429, 'QUEUE_FULL'],
    ['OUT_OF_MEMORY', 503, 503, 'PROVIDER_UNAVAILABLE'],
    ['MODEL_NOT_INSTALLED', 409, 409, 'PROVIDER_REJECTED'],
    ['INVALID_AUDIO', 422, 409, 'PROVIDER_REJECTED'],
    ['AUDIO_TOO_LONG', 413, 409, 'PROVIDER_REJECTED'],
    ['UNSUPPORTED_MEDIA', 415, 502, 'UNSUPPORTED_MEDIA'],
  ])('%s is told in its own words', async (code, status, answered, error) => {
    fake.refuse = { status, code, message: `because ${code}` };
    const res = await send('small');
    expect([res.status, res.body]).toEqual([answered, { error, message: `because ${code}` }]);
  });

  it('off is said, and no paid provider is asked instead', async () => {
    await EnvEntryModel.updateMany({}, { $set: { 'config.enabled': false } });
    const outbound = jest.spyOn(globalThis, 'fetch');
    const res = await send('small');
    expect([res.status, res.body.error]).toEqual([503, 'PROVIDER_UNAVAILABLE']);
    expect(outbound).not.toHaveBeenCalled();
    outbound.mockRestore();
  });

  it('anything unforeseen is an error without its details', async () => {
    const get = jest.spyOn(speechSettingsService, 'get').mockRejectedValue(new Error('secret inside'));
    const res = await send('small');
    expect([res.status, res.body]).toEqual([500, { error: 'INTERNAL', message: 'The test could not be run.' }]);
    get.mockRestore();
  });
});
