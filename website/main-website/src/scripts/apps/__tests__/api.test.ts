// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONSENT_HEADER } from '@duncit/utils';
import { ApiError, askApi, isRateLimited } from '../api';
import { readToken, saveSession } from '../session';
import { Refusal, stubApi } from './harness';

const URL = 'https://api.test/graphql';
const Q = 'query SiteThing { thing }';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('askApi', () => {
  it('posts the query with the visitor\'s consent and no token when signed out', async () => {
    const api = stubApi({ SiteThing: { thing: 1 } });
    expect(await askApi(URL, Q, { a: 1 })).toEqual({ thing: 1 });
    expect(api.sent[0].variables).toEqual({ a: 1 });
    expect(api.sent[0].headers[CONSENT_HEADER]).toBeTypeOf('string');
    expect(api.sent[0].headers.Authorization).toBeUndefined();
  });

  it('sends the token when signed in, with empty variables by default', async () => {
    saveSession('tok', 'A');
    const api = stubApi({ SiteThing: { thing: 2 } });
    await askApi(URL, Q);
    expect(api.sent[0].headers.Authorization).toBe('Bearer tok');
    expect(api.sent[0].variables).toEqual({});
  });

  it('throws the server\'s reason and code, and drops a token the server no longer accepts', async () => {
    saveSession('old', 'A');
    stubApi({ SiteThing: new Refusal('Sign in again', 'UNAUTHENTICATED') });
    const error = await askApi(URL, Q).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe('Sign in again');
    expect((error as ApiError).code).toBe('UNAUTHENTICATED');
    expect(readToken()).toBeNull();
  });

  it('keeps nothing to drop when a visitor is refused, and has no code for a plain refusal', async () => {
    stubApi({ SiteThing: new Refusal('Nope') });
    const error = (await askApi(URL, Q).catch((caught: unknown) => caught)) as ApiError;
    expect(error.code).toBeNull();
    stubApi({ SiteThing: new Refusal('Who?', 'UNAUTHENTICATED') });
    await expect(askApi(URL, Q)).rejects.toThrow('Who?');
  });

  it('reads a 429 with no JSON body as "too many requests"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ status: 429, json: async () => Promise.reject(new Error('not json')) })));
    const error = (await askApi(URL, Q).catch((caught: unknown) => caught)) as ApiError;
    expect(error.message).toBe('HTTP 429');
    expect(isRateLimited(error)).toBe(true);
  });

  it('names a failed answer with no data by its HTTP status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ status: 502, json: async () => ({}) })));
    const error = (await askApi(URL, Q).catch((caught: unknown) => caught)) as ApiError;
    expect(error.message).toBe('HTTP 502');
    expect(error.code).toBeNull();
  });
});

describe('isRateLimited', () => {
  it('is true only for the API\'s slow-down codes', () => {
    expect(isRateLimited(new ApiError('x', 'TOO_MANY_REQUESTS'))).toBe(true);
    expect(isRateLimited(new ApiError('x', 'RATE_LIMITED'))).toBe(true);
    expect(isRateLimited(new ApiError('x', 'BAD_USER_INPUT'))).toBe(false);
    expect(isRateLimited(new ApiError('x', null))).toBe(false);
    expect(isRateLimited(new Error('x'))).toBe(false);
  });
});
