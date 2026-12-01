/**
 * POST /intel/transcribe — who may use it and which model hears it: none of its
 * own, so it follows the Tech portal's speech-to-text default.
 */
jest.mock('@context', () => ({ resolveAuthUser: jest.fn() }));
jest.mock('@modules/ai/askDuncit/voice/askDuncit.voice', () => ({ ...jest.requireActual('@modules/ai/askDuncit/voice/askDuncit.voice'), transcribe: jest.fn() }));

import express from 'express';
import request from 'supertest';
import { resolveAuthUser } from '@context';
import { transcribe } from '@modules/ai/askDuncit/voice/askDuncit.voice';
import { buildIntelRouter } from '../../intel.router';

const auth = resolveAuthUser as unknown as jest.Mock;
const hear = transcribe as unknown as jest.Mock;
const app = express().use('/intel', buildIntelRouter());
const post = (mime = 'audio/webm') => request(app).post('/intel/transcribe').set('Content-Type', mime).send(Buffer.from('sound'));
let person = 0;

beforeEach(() => {
  person += 1;
  auth.mockReset().mockResolvedValue({ id: `voice-${person}`, roles: ['INTEL_USER'] });
  hear.mockReset().mockResolvedValue({ ok: true, value: 'Hello' });
});

it('hears a recording on the default speech-to-text model', async () => {
  const res = await post();
  expect([res.status, res.body]).toEqual([200, { text: 'Hello' }]);
  expect(hear).toHaveBeenCalledWith(expect.any(Buffer), 'audio/webm', { model: '', userId: `voice-${person}`, task: 'intel.transcribe' });
});

it('refuses somebody without Intel, and anything that is not sound', async () => {
  expect((await post('application/pdf')).status).toBe(415);
  auth.mockResolvedValue({ id: 'x', roles: ['USER'] });
  expect((await post()).status).toBe(401);
  auth.mockResolvedValue(null);
  expect((await post()).status).toBe(401);
  expect(hear).not.toHaveBeenCalled();
});

it('answers a failure with its reason', async () => {
  hear.mockResolvedValueOnce({ ok: false, code: 'TOO_LARGE', message: 'The recording is too long' });
  expect((await post()).status).toBe(413);
  hear.mockResolvedValueOnce({ ok: false, code: 'NOT_CONFIGURED', message: 'Voice needs an OpenAI key' });
  const res = await post();
  expect([res.status, res.body]).toEqual([422, { error: 'NOT_CONFIGURED', message: 'Voice needs an OpenAI key' }]);
});

it('slows down somebody who sends too many', async () => {
  for (let i = 0; i < 12; i += 1) expect((await post()).status).toBe(200);
  expect((await post()).status).toBe(429);
});
