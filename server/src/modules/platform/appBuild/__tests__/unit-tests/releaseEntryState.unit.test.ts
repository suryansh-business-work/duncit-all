import { appleEntryState, playEntryState, pubReleaseRecord } from '../../releaseEntryState';
import { releaseStateOf, type StoreReleaseStatus } from '../../storeRelease.rows';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import {
  appDefinition,
  appleTarget,
  appOwningIdentifier,
  isPrivateApp,
  isProductionTarget,
  MOBILE_APP_IDS,
  MOBILE_APP_LIST,
  otherApps,
  playTarget,
  STUDIO_APP_LIST,
  targetPlatform,
} from '../../appRegistry';
import { releaseChannelKeys } from '../../appBuild.apps';

jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

describe('a push in the shared vocabulary', () => {
  it.each([
    ['PUSHING', 'PRODUCTION', false, 'UPLOADING'],
    ['FAILED', 'PRODUCTION', false, 'FAILED'],
    ['RELEASED', 'INTERNAL', false, 'TESTING'],
    ['RELEASED', 'CLOSED', false, 'TESTING'],
    ['RELEASED', 'PRODUCTION', false, 'SUBMITTED'],
    ['RELEASED', 'PRODUCTION', true, 'READY_FOR_RELEASE'],
  ] as const)('Google Play %s on %s (draft %s) is %s', (status, track, draft, expected) => {
    expect(playEntryState({ status, track, draft })).toBe(expected);
  });

  it.each([
    ['PUSHING', 'TESTFLIGHT', 'UPLOAD', 'UPLOADING'],
    ['PUSHING', 'TESTFLIGHT', 'PROCESSING', 'PROCESSING'],
    ['PUSHING', 'APP_STORE', 'LISTING', 'READY_FOR_REVIEW'],
    ['PUSHING', 'APP_STORE', 'SUBMIT', 'READY_FOR_REVIEW'],
    ['FAILED', 'APP_STORE', 'UPLOAD', 'FAILED'],
    ['RELEASED', 'TESTFLIGHT', 'DONE', 'READY_FOR_TESTING'],
    ['RELEASED', 'APP_STORE', 'DONE', 'SUBMITTED'],
  ] as const)('Apple %s on %s at %s is %s', (status, track, step, expected) => {
    expect(appleEntryState({ status, track, step })).toBe(expected);
  });

  it('never says RELEASED for a push: only a store’s own status does', () => {
    const statuses: StoreReleaseStatus[] = ['PREPARING', 'WAITING', 'IN_REVIEW', 'APPROVED', 'LIVE', 'TESTING', 'ROLLING_OUT', 'HALTED', 'REJECTED', 'WITHDRAWN', 'REPLACED', 'REMOVED', 'OTHER'];
    expect(statuses.filter((s) => releaseStateOf(s) === 'RELEASED')).toEqual(['LIVE', 'ROLLING_OUT', 'REPLACED']);
    expect(releaseStateOf('APPROVED')).toBe('READY_FOR_RELEASE');
  });

  it('reads an entry from before releases kept their distribution as having none', () => {
    expect(pubReleaseRecord({} as never)).toEqual({ distribution: '', organizations: [], release_notes: '' });
  });
});

describe('the application registry', () => {
  it('reads a row with no app as the member app, and never confuses the two', () => {
    expect(appDefinition(undefined).name).toBe('Duncit');
    expect(appDefinition('CRM').name).toBe('Duncit CRM');
    expect(appDefinition('UNKNOWN' as never).app).toBe('DUNCIT');
    expect(otherApps('CRM')).toEqual(['DUNCIT', 'VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG']);
    expect(otherApps('DUNCIT')).toEqual(['CRM', 'VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG']);
    expect(otherApps('GIG')).toEqual(['DUNCIT', 'CRM', 'VENUE', 'HOST', 'CLUB', 'BRAND']);
    expect([isPrivateApp('CRM', 'IOS'), isPrivateApp('CRM', 'ANDROID'), isPrivateApp('DUNCIT', 'IOS')]).toEqual([true, true, false]);
  });

  it('declares Venue Studio as a public app of its own, with its own identifiers and Play key', () => {
    expect(MOBILE_APP_IDS).toEqual(['DUNCIT', 'CRM', 'VENUE', 'HOST', 'CLUB', 'BRAND', 'GIG']);
    expect(MOBILE_APP_LIST.map((definition) => definition.slug)).toEqual(['duncit', 'duncit-crm', 'venue-studio', 'host-studio', 'club-studio', 'brand-studio', 'gig-jobs']);
    expect(appDefinition('VENUE')).toMatchObject({
      name: 'Venue Studio',
      audience: 'PUBLIC',
      distribution: { ANDROID: 'PUBLIC', IOS: 'PUBLIC' },
      identifierKey: { ANDROID: 'GOOGLE_PLAY_VENUE_PACKAGE_NAME', IOS: 'APP_STORE_CONNECT_VENUE_BUNDLE_ID' },
      playAccountKeys: ['GOOGLE_PLAY_VENUE_SERVICE_ACCOUNT_JSON', 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'],
      supportsTablet: false,
      stagedRollout: true,
      externalTesting: true,
      iosCapabilities: true,
    });
    expect([isPrivateApp('VENUE', 'IOS'), isPrivateApp('VENUE', 'ANDROID')]).toEqual([false, false]);
  });

  it.each([
    ['HOST', 'Host Studio', 'host', 'HOST'],
    ['CLUB', 'Club Admin Studio', 'club', 'CLUB'],
    ['BRAND', 'Brand Studio', 'brand', 'ECOMM'],
    ['GIG', 'Gig Jobs', 'gig', null],
  ] as const)('declares %s as a public studio app with keys of its own and the shared Play key as fallback', (app, name, studio, mode) => {
    expect(appDefinition(app)).toMatchObject({
      name,
      studio,
      studioMode: mode,
      audience: 'PUBLIC',
      distribution: { ANDROID: 'PUBLIC', IOS: 'PUBLIC' },
      identifierKey: { ANDROID: `GOOGLE_PLAY_${app}_PACKAGE_NAME`, IOS: `APP_STORE_CONNECT_${app}_BUNDLE_ID` },
      playAccountKeys: [`GOOGLE_PLAY_${app}_SERVICE_ACCOUNT_JSON`, 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON'],
      channelKeys: { PRODUCTION: `SLACK_${app}_ANDROID_BUILDS_CHANNEL`, STAGING: `SLACK_${app}_ANDROID_STAGING_BUILDS_CHANNEL` },
      workflowFiles: { ANDROID: 'studio-android-build.yml', IOS: 'studio-ios-build.yml' },
      supportsTablet: false,
      stagedRollout: true,
      externalTesting: true,
      iosCapabilities: true,
    });
    expect([isPrivateApp(app, 'IOS'), isPrivateApp(app, 'ANDROID')]).toEqual([false, false]);
  });

  it('lists the studio apps in the registry order, and never the member app or Duncit CRM', () => {
    expect(STUDIO_APP_LIST.map((definition) => [definition.app, definition.studio])).toEqual([
      ['VENUE', 'venue'],
      ['HOST', 'host'],
      ['CLUB', 'club'],
      ['BRAND', 'brand'],
      ['GIG', 'gig'],
    ]);
    expect([appDefinition('DUNCIT').studio, appDefinition('CRM').studio]).toEqual([null, null]);
  });

  it('names the other app an identifier belongs to, and nobody for an empty one', async () => {
    const ids: Record<string, string> = { GOOGLE_PLAY_PACKAGE_NAME: 'com.duncit.mobile', GOOGLE_PLAY_CRM_PACKAGE_NAME: ' com.duncit.crm ' };
    jest.mocked(getRuntimeEnvValue).mockImplementation(async (key: string) => ids[key] ?? '');
    await expect(appOwningIdentifier('VENUE', 'ANDROID', 'com.duncit.crm')).resolves.toBe('CRM');
    await expect(appOwningIdentifier('VENUE', 'ANDROID', 'com.duncit.mobile')).resolves.toBe('DUNCIT');
    await expect(appOwningIdentifier('VENUE', 'ANDROID', 'com.duncit.venuestudio')).resolves.toBeNull();
    await expect(appOwningIdentifier('HOST', 'ANDROID', 'com.duncit.crm')).resolves.toBe('CRM');
    await expect(appOwningIdentifier('DUNCIT', 'ANDROID', 'com.duncit.mobile')).resolves.toBeNull();
    await expect(appOwningIdentifier('VENUE', 'ANDROID', '')).resolves.toBeNull();
  });

  it('knows which targets reach everyone, and on which platform', () => {
    expect([playTarget('INTERNAL'), playTarget('CLOSED'), playTarget('PRODUCTION'), appleTarget('TESTFLIGHT'), appleTarget('APP_STORE')]).toEqual([
      'PLAY_INTERNAL', 'PLAY_CLOSED', 'PLAY_PRODUCTION', 'TESTFLIGHT', 'APP_REVIEW',
    ]);
    expect(isProductionTarget('PLAY_CLOSED')).toBe(false);
    expect(isProductionTarget('APP_REVIEW')).toBe(true);
    expect([targetPlatform('PLAY_CLOSED'), targetPlatform('TESTFLIGHT')]).toEqual(['ANDROID', 'IOS']);
  });

  it('announces Duncit CRM releases in its own channel first', () => {
    expect(releaseChannelKeys('DUNCIT', 'IOS')).toBe('SLACK_IOS_BUILDS_CHANNEL');
    expect(releaseChannelKeys('CRM', 'ANDROID')).toEqual(['SLACK_CRM_ANDROID_BUILDS_CHANNEL', 'SLACK_ANDROID_BUILDS_CHANNEL']);
  });
});
