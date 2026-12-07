import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookingApiError, errorsOf, errorText, gqlRequest } from '../src/api';

const respond = (body: unknown) => vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(Response.json(body))));

afterEach(() => vi.unstubAllGlobals());

describe('gqlRequest', () => {
  it('posts the query and variables as JSON and resolves the data', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(Response.json({ data: { ping: 'pong' } })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(gqlRequest('https://api.test/graphql', 'query Ping { ping }', { a: 1 }, 'fallback')).resolves.toEqual({ ping: 'pong' });
    expect(fetchMock).toHaveBeenCalledWith('https://api.test/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'query Ping { ping }', variables: { a: 1 } }),
    });
  });

  it("rejects with the server's own sentence and its code", async () => {
    respond({ errors: [{ message: 'That slot was just taken', extensions: { code: 'CONFLICT' } }] });
    const failure = await gqlRequest('u', 'q', {}, 'fallback').catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(BookingApiError);
    expect(failure).toMatchObject({ message: 'That slot was just taken', code: 'CONFLICT', field: null, name: 'BookingApiError' });
    expect((failure as BookingApiError).errors).toHaveLength(1);
  });

  it('carries the field a refusal names, so the page can go back to that box', async () => {
    respond({ errors: [{ message: 'You are already onboarded.', extensions: { code: 'CONFLICT', field: 'phone_number' } }] });
    await expect(gqlRequest('u', 'q', {}, 'fallback')).rejects.toMatchObject({ code: 'CONFLICT', field: 'phone_number' });
  });

  it('falls back to its own sentence when the error has none, and keeps a missing code null', async () => {
    respond({ errors: [{ extensions: { code: 42 } }] });
    await expect(gqlRequest('u', 'q', {}, 'fallback')).rejects.toMatchObject({ message: 'fallback', code: null });
  });

  it('rejects with the fallback when the answer carries no data', async () => {
    respond({ data: null });
    await expect(gqlRequest('u', 'q', {}, 'fallback')).rejects.toMatchObject({ message: 'fallback', code: null, errors: [] });
  });

  it('rejects with the fallback when the request never gets an answer', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
    await expect(gqlRequest('u', 'q', {}, 'fallback')).rejects.toMatchObject({ message: 'fallback' });
  });

  it('rejects with the fallback when the answer is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502 }))));
    await expect(gqlRequest('u', 'q', {}, 'fallback')).rejects.toMatchObject({ message: 'fallback' });
  });
});

describe('errorsOf', () => {
  it("hands over a refusal's GraphQL errors, and none for a failure that is not one", () => {
    const errors = [{ message: 'Wrong', extensions: { code: 'CAPTCHA_WRONG' } }];
    expect(errorsOf(new BookingApiError('Wrong', errors))).toBe(errors);
    expect(errorsOf(new Error('boom'))).toEqual([]);
  });
});

describe('errorText', () => {
  it("shows the server's sentence for a refusal and the fallback for anything else", () => {
    expect(errorText(new BookingApiError('Email already used'), 'fallback')).toBe('Email already used');
    expect(errorText(new Error('boom'), 'fallback')).toBe('fallback');
    expect(errorText('nope', 'fallback')).toBe('fallback');
  });
});
