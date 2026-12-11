/**
 * Which installed app a request comes from: only a native store build of one of
 * Duncit's apps counts, and the store identifier decides between the member app
 * and Venue Studio — never the client's word for it.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { APP_ID_HEADER, APP_VERSION_HEADER, installIdentity, versionOf } from '../../installIdentity';

// iOS: Duncit CRM has no bundle ID yet, and Venue Studio was (wrongly) given the member app's.
const VALUES: Record<string, string> = {
  GOOGLE_PLAY_PACKAGE_NAME: 'com.duncit.mobile',
  GOOGLE_PLAY_CRM_PACKAGE_NAME: 'com.duncit.crm',
  GOOGLE_PLAY_VENUE_PACKAGE_NAME: ' com.duncit.venue ',
  APP_STORE_CONNECT_BUNDLE_ID: 'com.duncit.mobile',
  APP_STORE_CONNECT_CRM_BUNDLE_ID: '',
  APP_STORE_CONNECT_VENUE_BUNDLE_ID: 'com.duncit.mobile',
};
(getRuntimeEnvValue as jest.Mock).mockImplementation(async (key: string) => VALUES[key] ?? '');

const native = (platform: string, extra: Record<string, string | string[]> = {}) => ({
  headers: { 'x-duncit-surface': 'NATIVE', 'x-duncit-platform': platform, ...extra },
});

describe('installIdentity', () => {
  it('is nobody for a browser or an unknown surface', async () => {
    expect(await installIdentity({ headers: { 'x-duncit-surface': 'MWEB' } })).toBeNull();
    expect(await installIdentity({ headers: {} })).toBeNull();
  });

  it('reads an old member build, which sends no identifier, as Duncit', async () => {
    expect(await installIdentity(native('android', { [APP_VERSION_HEADER]: '1.87.1591' }))).toEqual({
      app: 'DUNCIT',
      platform: 'ANDROID',
      version: '1.87.1591',
    });
  });

  it('reads an old CRM build by the app key it always sent', async () => {
    expect(await installIdentity(native('ios', { 'x-duncit-app': 'crm-app' }))).toEqual({ app: 'CRM', platform: 'IOS', version: '' });
  });

  it('tells Venue Studio from the member app by the identifier configured for it', async () => {
    expect(await installIdentity(native('android', { [APP_ID_HEADER]: 'com.duncit.venue', [APP_VERSION_HEADER]: ['2.0.1', '9.9.9'] }))).toEqual({
      app: 'VENUE',
      platform: 'ANDROID',
      version: '2.0.1',
    });
    expect(await installIdentity(native('android', { [APP_ID_HEADER]: 'com.duncit.mobile', 'x-duncit-app': 'crm-app' }))).toMatchObject({ app: 'DUNCIT' });
  });

  it('gives an identifier two apps share to the first app, and skips one that is not set', async () => {
    expect(await installIdentity(native('ios', { [APP_ID_HEADER]: 'com.duncit.mobile' }))).toMatchObject({ app: 'DUNCIT', platform: 'IOS' });
    expect(await installIdentity(native('ios', { [APP_ID_HEADER]: '' }))).toMatchObject({ app: 'DUNCIT' });
  });

  it('refuses an identifier no app is configured with', async () => {
    expect(await installIdentity(native('android', { [APP_ID_HEADER]: 'com.someone.else' }))).toBeNull();
  });

  it('reads the configured identifiers once per platform, not on every request', async () => {
    const calls = (getRuntimeEnvValue as jest.Mock).mock.calls.length;
    await installIdentity(native('android', { [APP_ID_HEADER]: 'com.duncit.crm' }));
    await installIdentity(native('ios', { [APP_ID_HEADER]: 'com.duncit.mobile' }));
    expect((getRuntimeEnvValue as jest.Mock).mock.calls.length).toBe(calls);
  });
});

describe('versionOf', () => {
  it.each(['1.2', '1.87.1591', '10.0.0.3'])('trusts %s as a version', (raw) => expect(versionOf(raw)).toBe(raw));
  it.each(['', '1', 'v1.2.3', '1.2.3.4.5', '1.2-beta', '1.2.3; drop'])('does not trust %p', (raw) => expect(versionOf(raw)).toBe(''));
});
