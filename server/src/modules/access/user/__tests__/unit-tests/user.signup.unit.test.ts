import { requestIdentity } from '@observability/requestIdentity';
import { signupPlatformOf, signupStamp } from '../../user.signup';
import { shapeUserDoc } from '../../user.accounts';

/**
 * The sign-up platform an account is created with, read from the request's
 * declared client — the one value that lets registrations be split by
 * platform without counting anybody twice.
 */

describe('signupPlatformOf', () => {
  it.each([
    [{ surface: 'NATIVE', platform: 'ANDROID' }, 'ANDROID'],
    [{ surface: 'native', platform: 'ios' }, 'IOS'],
    [{ surface: 'NATIVE', user_agent: 'okhttp/4.12.0' }, 'ANDROID'],
    [{ surface: 'NATIVE', user_agent: 'Duncit/1 CFNetwork/1498 Darwin/24' }, 'IOS'],
    // The native web build runs in a browser: it is the member web.
    [{ surface: 'NATIVE', user_agent: 'Mozilla/5.0 (Linux; Android 14)' }, 'MWEB'],
    [{ surface: 'MWEB' }, 'MWEB'],
    [{ surface: 'ADMIN_PORTAL' }, 'OTHER'],
    [{ surface: 'PORTAL' }, 'OTHER'],
    [{ surface: 'WEBSITE' }, 'OTHER'],
    [{ client: { kind: 'MCP' } }, 'OTHER'],
  ])('names %j as %s', (identity, expected) => {
    expect(signupPlatformOf(identity as never)).toBe(expected);
  });

  it.each([
    [undefined],
    [{}],
    [{ surface: 'NATIVE' }],
    [{ surface: 'NATIVE', user_agent: 'curl/8.4' }],
    [{ surface: 'SOMETHING_ELSE' }],
  ])('names nothing for %j', (identity) => {
    expect(signupPlatformOf(identity as never)).toBeNull();
  });
});

describe('signupStamp and shapeUserDoc', () => {
  const input = { first_name: 'Asha', last_name: 'K', email: 'Asha@Example.com' };

  it('records the platform of the request in flight, as RECORDED', () => {
    const doc = requestIdentity.run({ surface: 'NATIVE', platform: 'IOS' }, () => shapeUserDoc(input));
    expect(doc).toMatchObject({ signup: { platform: 'IOS', source: 'RECORDED' }, auth: { email: 'asha@example.com' } });
  });

  it('records nothing outside a request (a seed or a script)', () => {
    expect(signupStamp()).toEqual({});
    expect(shapeUserDoc(input)).not.toHaveProperty('signup');
  });

  it('records a staff-created account as OTHER', () => {
    expect(requestIdentity.run({ surface: 'ADMIN_PORTAL' }, () => signupStamp())).toEqual({ signup: { platform: 'OTHER', source: 'RECORDED' } });
  });
});
