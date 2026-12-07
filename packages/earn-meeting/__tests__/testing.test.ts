import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAPTCHA, CONTACT_FREE, english, mockApi, ok, refused } from '../src/testing';

afterEach(() => vi.unstubAllGlobals());

/** The fixtures other suites lean on: if they lie, every suite that uses them lies too. */
describe('the testing fixtures', () => {
  it('reads the shipped English and refuses a key the bundle does not hold', () => {
    expect(english('earnRoles.booking.policyAcceptAll')).toBe('Accept all');
    expect(() => english('earnRoles.booking.noSuchKey')).toThrow('No shipped copy for earnRoles.booking.noSuchKey');
  });

  it('answers by operation name, records every call, and flags an operation with no handler', async () => {
    const api = mockApi({ Known: (variables) => ok({ echo: variables }) });
    const post = (query: string, variables?: Record<string, unknown>) =>
      fetch('https://api.test/graphql', { method: 'POST', body: JSON.stringify({ query, variables }) }).then((res) => res.json());

    await expect(post('query Known($a: Int) { x }', { a: 1 })).resolves.toEqual({ data: { echo: { a: 1 } } });
    await expect(post('mutation Unknown { y }')).resolves.toEqual(refused('No handler for Unknown'));
    expect(api.ops()).toEqual(['Known', 'Unknown']);
    expect(api.calls[1].variables).toEqual({});
    expect(api.unexpected).toEqual(['Unknown']);
  });

  it('answers the contact check as free and serves a captcha challenge, in the API shapes', () => {
    expect(CONTACT_FREE.EarnRoleContactCheck()).toEqual(ok({ earnMeetingContactCheck: { email_block: null, phone_block: null } }));
    expect(CAPTCHA.CaptchaChallenge()).toEqual(ok({ captchaChallenge: { token: 'cap-1', image: 'data:image/png;base64,AAA', expires_in: 300 } }));
  });

  it('builds refusals with and without a code and field', () => {
    expect(refused('No')).toEqual({ errors: [{ message: 'No', extensions: {} }] });
    expect(refused('Taken', 'CONFLICT')).toEqual({ errors: [{ message: 'Taken', extensions: { code: 'CONFLICT' } }] });
    expect(refused('Taken', 'CONFLICT', 'email')).toEqual({ errors: [{ message: 'Taken', extensions: { code: 'CONFLICT', field: 'email' } }] });
  });
});
