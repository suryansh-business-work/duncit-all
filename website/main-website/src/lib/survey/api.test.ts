import { describe, expect, it } from 'vitest';
import { SurveyApiError, createSurveyApi, type SurveyFetch } from './api';
import { survey } from './__tests__/fixtures';

interface Call {
  url: string;
  query: string;
  variables: Record<string, unknown>;
}

/** An API that answers each call with the next payload, and records what was asked. */
function fakeApi(...payloads: unknown[]) {
  const calls: Call[] = [];
  const send: SurveyFetch = async (url, init) => {
    const body = JSON.parse(init.body) as { query: string; variables: Record<string, unknown> };
    calls.push({ url, query: body.query, variables: body.variables });
    const payload = payloads.shift();
    return { status: 200, json: async () => (payload instanceof Error ? Promise.reject(payload) : payload) };
  };
  return { api: createSurveyApi('https://api.test/graphql', send), calls };
}

const session = { response_id: 'r1', token: 't1' };

describe('loading the survey', () => {
  it('asks for it by code', async () => {
    const { api, calls } = fakeApi({ data: { publicExternalSurvey: survey() } });
    await expect(api.survey('Ab12Cd34Ef')).resolves.toEqual(survey());
    expect(calls[0]).toMatchObject({ url: 'https://api.test/graphql', variables: { code: 'Ab12Cd34Ef' } });
    expect(calls[0].query).toContain('publicExternalSurvey(code: $code)');
  });

  it('is null when the API says there is no such survey', async () => {
    const { api } = fakeApi({ errors: [{ message: 'This survey is not available', extensions: { code: 'NOT_FOUND' } }] });
    await expect(api.survey('Ab12Cd34Ef')).resolves.toBeNull();
  });

  it('fails on any other error, so the page can offer a retry', async () => {
    const { api } = fakeApi({ errors: [{ message: 'Boom', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] });
    await expect(api.survey('Ab12Cd34Ef')).rejects.toMatchObject({ name: 'SurveyApiError', code: 'INTERNAL_SERVER_ERROR', message: 'Boom' });
  });

  it('fails when the answer is not GraphQL at all', async () => {
    const { api } = fakeApi(new Error('not json'));
    await expect(api.survey('Ab12Cd34Ef')).rejects.toThrow('The API answered 200');
  });
});

describe('answering', () => {
  it('starts a response with where it came from', async () => {
    const { api, calls } = fakeApi({ data: { startExternalSurvey: session } });
    await expect(api.start('Ab12Cd34Ef', { device: 'MOBILE' })).resolves.toEqual(session);
    expect(calls[0].variables).toEqual({ input: { code: 'Ab12Cd34Ef', tracking: { device: 'MOBILE' } } });
  });

  it('counts a view, saves progress, submits, resends and verifies with the token', async () => {
    const otp = { sent: true, expires_at: null, resend_after_seconds: 30, expires_in_minutes: 10, test_code: null, error: null };
    const submitted = { status: 'COMPLETED', needs_verification: true, email: 'r@x.in', otp };
    const { api, calls } = fakeApi(
      { data: { recordExternalSurveyView: true } },
      { data: { saveExternalSurveyProgress: { progress: 50, answered_count: 1 } } },
      { data: { submitExternalSurvey: submitted } },
      { data: { resendExternalSurveyCode: otp } },
      { data: { verifyExternalSurveyEmail: { verified: true, email: 'r@x.in' } } }
    );
    await expect(api.view('Ab12Cd34Ef')).resolves.toBe(true);
    await expect(api.save(session, [{ qid: 'a', value: 'hi' }])).resolves.toBe(50);
    await expect(api.submit({ ...session, answers: [], email: 'r@x.in', captcha_token: 'c', captcha_answer: 'x' })).resolves.toEqual(submitted);
    await expect(api.resend(session)).resolves.toEqual(otp);
    await expect(api.verify(session, '123456')).resolves.toBe(true);
    expect(calls.map((call) => call.variables)).toEqual([
      { code: 'Ab12Cd34Ef' },
      { input: { ...session, answers: [{ qid: 'a', value: 'hi' }] } },
      { input: { ...session, answers: [], email: 'r@x.in', captcha_token: 'c', captcha_answer: 'x' } },
      { input: session },
      { input: { ...session, code: '123456' } },
    ]);
  });

  it('keeps the per-question problems the API sends back', async () => {
    const { api } = fakeApi({ errors: [{ message: 'Some answers need a fix', extensions: { code: 'BAD_USER_INPUT', fields: { a: 'This question is required' } } }] });
    const error = await api.submit({ ...session, answers: [] }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(SurveyApiError);
    expect(error).toMatchObject({ code: 'BAD_USER_INPUT', fields: { a: 'This question is required' } });
  });

  it('fails with an empty answer and no errors', async () => {
    const { api } = fakeApi({ data: null });
    await expect(api.view('Ab12Cd34Ef')).rejects.toMatchObject({ code: '', fields: {}, errors: [] });
  });
});
