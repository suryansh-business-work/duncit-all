/**
 * The release rules against a real database: which artifact may go out as which
 * app, when a private app may reach production, what has to be confirmed, and
 * one production release at a time. The store's public page is the only mock.
 */
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('../../mobileApp.visibility', () => ({ readPublicVisibility: jest.fn() }));
jest.mock('../../storeChecklist', () => ({ checklistPolicyItems: jest.fn() }));

import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { MobileAppStateModel, MobileReleaseLockModel } from '../../mobileApp.model';
import { distributionStateOf, mobileAppState, pubMobileAppState, setupGaps } from '../../mobileApp.state';
import { readPublicVisibility } from '../../mobileApp.visibility';
import { acquireReleaseLock, freeReleaseLock, isReleaseLocked } from '../../releaseLock';
import { checklistPolicyItems } from '../../storeChecklist';
import { assertConfirmed, assertReleasePolicy, policyChecks, releaseRecord } from '../../releasePolicy';

const IDS: Record<string, string> = {
  GOOGLE_PLAY_PACKAGE_NAME: 'com.duncit.mobile',
  GOOGLE_PLAY_CRM_PACKAGE_NAME: 'com.duncit.crm',
  APP_STORE_CONNECT_BUNDLE_ID: 'com.duncit.mobile',
  APP_STORE_CONNECT_CRM_BUNDLE_ID: 'com.duncit.crm',
};
const env = (over: Record<string, string> = {}) =>
  (getRuntimeEnvValue as jest.Mock).mockImplementation(async (key: string) => ({ ...IDS, ...over })[key] ?? '');
const visible = (answer: 'YES' | 'NO' | 'UNKNOWN', detail = 'detail') =>
  (readPublicVisibility as jest.Mock).mockResolvedValue({ visible: answer, detail });

const member = { app: 'DUNCIT' as const, bundle_id: 'com.duncit.mobile' };
const crm = { app: 'CRM' as const, bundle_id: 'com.duncit.crm' };

const confirmCrm = (platform: 'ANDROID' | 'IOS') =>
  MobileAppStateModel.create({
    app: 'CRM',
    platform,
    organizations: [{ organization_id: 'LC0123abcd', name: 'Duncit', description: '' }],
    enrollment_status: 'CONFIRMED',
    distribution_status: 'CONFIRMED',
    confirmed_at: new Date(),
    confirmed_by: 'ops@duncit.com',
  });

beforeEach(() => {
  env();
  visible('NO');
  (checklistPolicyItems as jest.Mock).mockReset().mockResolvedValue([]);
});

describe('what the stores themselves will ask for', () => {
  const item = { key: 'ios_age_rating', status: 'BLOCK' as const, detail: 'The age rating questions are not answered.', fix: 'Answer them.' };

  it('joins a production push’s checks, with the build being released', async () => {
    (checklistPolicyItems as jest.Mock).mockResolvedValue([item]);
    const checks = await policyChecks(member, 'APP_REVIEW');
    expect(checks.map((check) => check.key)).toEqual(['identity', 'distribution', 'ios_age_rating']);
    expect(checklistPolicyItems).toHaveBeenCalledWith(member);
  });

  it('refuses a production push while one of them blocks, in the store’s own words', async () => {
    (checklistPolicyItems as jest.Mock).mockResolvedValue([item, { key: 'ios_icon', status: 'WARN', detail: 'later' }]);
    await expect(assertReleasePolicy(member, 'APP_REVIEW')).rejects.toThrow('The age rating questions are not answered.');
  });

  it('asks for none of it on a testing push, which no store reviews', async () => {
    (checklistPolicyItems as jest.Mock).mockResolvedValue([item]);
    await expect(assertReleasePolicy(member, 'TESTFLIGHT')).resolves.toBeUndefined();
    await expect(assertReleasePolicy(member, 'PLAY_INTERNAL')).resolves.toBeUndefined();
    expect(checklistPolicyItems).not.toHaveBeenCalled();
  });
});

describe('identity', () => {
  it('lets a build out under its own identifier', async () => {
    const [identity] = await policyChecks(member, 'PLAY_PRODUCTION');
    expect(identity).toEqual({ key: 'identity', status: 'PASS', detail: 'com.duncit.mobile' });
    await expect(assertReleasePolicy(member, 'APP_REVIEW')).resolves.toBeUndefined();
  });

  it('refuses another application’s artifact, whichever app the row says it is', async () => {
    await expect(assertReleasePolicy({ app: 'DUNCIT', bundle_id: 'com.duncit.crm' }, 'PLAY_PRODUCTION')).rejects.toThrow(
      'This build is com.duncit.crm, but Duncit is released as com.duncit.mobile.'
    );
    await confirmCrm('IOS');
    await expect(assertReleasePolicy({ app: 'CRM', bundle_id: 'com.duncit.mobile' }, 'APP_REVIEW')).rejects.toThrow(
      'This build is com.duncit.mobile, but Duncit CRM is released as com.duncit.crm.'
    );
  });

  it('refuses when no identifier is set, or both applications share one', async () => {
    env({ GOOGLE_PLAY_PACKAGE_NAME: '' });
    await expect(assertReleasePolicy(member, 'PLAY_INTERNAL')).rejects.toThrow('No identifier is set for Duncit');
    env({ GOOGLE_PLAY_CRM_PACKAGE_NAME: 'com.duncit.mobile' });
    await expect(assertReleasePolicy(member, 'PLAY_INTERNAL')).rejects.toThrow('have the same identifier (com.duncit.mobile)');
  });

  it('warns about an old member build with no identifier, and refuses a CRM one', async () => {
    const [old] = await policyChecks({ app: 'DUNCIT', bundle_id: '' }, 'PLAY_INTERNAL');
    expect(old).toMatchObject({ key: 'identity', status: 'WARN' });
    await expect(assertReleasePolicy({ app: 'CRM', bundle_id: '' }, 'PLAY_INTERNAL')).rejects.toThrow('cannot be shown to be Duncit CRM');
  });

  it('reads a row from before the app field as the member app', async () => {
    await expect(assertReleasePolicy({ app: undefined as never, bundle_id: 'com.duncit.mobile' }, 'TESTFLIGHT')).resolves.toBeUndefined();
  });
});

describe('private distribution', () => {
  it('never asks the public application for organizations', async () => {
    const [, distribution] = await policyChecks(member, 'PLAY_PRODUCTION');
    expect(distribution).toEqual({ key: 'distribution', status: 'PASS', detail: '' });
    expect(readPublicVisibility).not.toHaveBeenCalled();
  });

  it('blocks a production release of Duncit CRM until an organization is set and confirmed', async () => {
    await expect(assertReleasePolicy(crm, 'PLAY_PRODUCTION')).rejects.toThrow('No organization is set');
    await MobileAppStateModel.updateOne(
      { app: 'CRM', platform: 'ANDROID' },
      { $set: { organizations: [{ organization_id: 'LC0123abcd', name: '', description: '' }] } }
    );
    await expect(assertReleasePolicy(crm, 'PLAY_PRODUCTION')).rejects.toThrow(
      'Confirm the organization account, the private distribution setting in Settings → Distribution.'
    );
    await MobileAppStateModel.updateOne(
      { app: 'CRM', platform: 'ANDROID' },
      { $set: { enrollment_status: 'CONFIRMED', distribution_status: 'CONFIRMED' } }
    );
    await expect(assertReleasePolicy(crm, 'PLAY_PRODUCTION')).rejects.toThrow('Confirm the private distribution in Settings');
  });

  it('lets a confirmed Duncit CRM release out, naming the organizations', async () => {
    await confirmCrm('ANDROID');
    const [, distribution] = await policyChecks(crm, 'PLAY_PRODUCTION');
    expect(distribution).toEqual({ key: 'distribution', status: 'PASS', detail: 'Duncit' });
  });

  it('confirms each store on its own: a confirmed Android says nothing about iOS', async () => {
    await confirmCrm('ANDROID');
    await expect(assertReleasePolicy(crm, 'APP_REVIEW')).rejects.toThrow('No organization is set');
  });

  it('blocks a confirmed release the moment the store shows a public page, and keeps the answer', async () => {
    await confirmCrm('IOS');
    visible('YES', 'The App Store lists this bundle ID publicly.');
    await expect(assertReleasePolicy(crm, 'APP_REVIEW')).rejects.toThrow('It needs a new app record before it can be released.');
    const state = await mobileAppState('CRM', 'IOS');
    expect(state.public_check).toMatchObject({ visible: 'YES', detail: 'The App Store lists this bundle ID publicly.' });
    expect(state.public_check.checked_at).toBeInstanceOf(Date);
  });

  it('blocks production when the public page could not be checked, but not a testing push', async () => {
    await confirmCrm('ANDROID');
    visible('UNKNOWN', 'timed out');
    await expect(assertReleasePolicy(crm, 'PLAY_PRODUCTION')).rejects.toThrow('It could not be checked that this app has no public page: timed out');
    await expect(assertReleasePolicy(crm, 'PLAY_INTERNAL')).resolves.toBeUndefined();
  });

  it('only warns on a testing push of an unconfigured Duncit CRM: it reaches named testers', async () => {
    const [, distribution] = await policyChecks(crm, 'TESTFLIGHT');
    expect(distribution).toMatchObject({ key: 'distribution', status: 'WARN' });
  });
});

describe('the state row', () => {
  it('is one per app and platform, however many ask at once', async () => {
    await MobileAppStateModel.createIndexes();
    await Promise.all([mobileAppState('CRM', 'IOS'), mobileAppState('CRM', 'IOS'), mobileAppState('CRM', 'IOS')]);
    expect(await MobileAppStateModel.countDocuments({ app: 'CRM', platform: 'IOS' })).toBe(1);
  });

  it('never needs organizations for the public application, and reports a confirmation as an operator’s', async () => {
    const state = await mobileAppState('DUNCIT', 'IOS');
    expect(distributionStateOf('DUNCIT', 'IOS', state)).toBe('NOT_REQUIRED');
    expect(setupGaps(state)).toEqual(['an organization ID', 'the organization account', 'the private distribution setting']);
    expect(pubMobileAppState(state)).toMatchObject({ verification_source: 'NONE', confirmed_at: null, public_visibility: 'UNKNOWN', state: 'NOT_REQUIRED' });
    const confirmed = pubMobileAppState(await confirmCrm('IOS'));
    expect(confirmed).toMatchObject({ verification_source: 'OPERATOR', confirmed_by: 'ops@duncit.com', state: 'CONFIRMED' });
    expect(confirmed.organizations).toEqual([{ organization_id: 'LC0123abcd', name: 'Duncit', description: '' }]);
  });
});

describe('confirmation', () => {
  const build = { app: 'CRM' as const, version: '1.2.0' };
  const confirm = { app: 'CRM' as const, identifier: 'com.duncit.crm', version: '1.2.0', idempotency_key: 'key-1' };

  it('is not needed for testers', async () => {
    await expect(assertConfirmed(build, 'PLAY_INTERNAL', null)).resolves.toBe('');
    await expect(assertConfirmed(build, 'TESTFLIGHT', { ...confirm, idempotency_key: ' k ' })).resolves.toBe('k');
  });

  it('is needed for production, and answers with the press’s own key', async () => {
    await expect(assertConfirmed(build, 'APP_REVIEW', undefined)).rejects.toThrow('Confirm this production release first');
    await expect(assertConfirmed(build, 'APP_REVIEW', { ...confirm, idempotency_key: '  ' })).rejects.toThrow('Confirm this production release first');
    await expect(assertConfirmed(build, 'APP_REVIEW', confirm)).resolves.toBe('key-1');
  });

  it.each([
    ['another application', { app: 'DUNCIT' as const }],
    ['another identifier', { identifier: 'com.duncit.mobile' }],
    ['another version', { version: '1.1.0' }],
  ])('refuses %s', async (_what, over) => {
    await expect(assertConfirmed(build, 'PLAY_PRODUCTION', { ...confirm, ...over })).rejects.toThrow('What was confirmed is not this build');
  });

  it('keeps how a release was distributed, with organizations only for the private application', async () => {
    await confirmCrm('ANDROID');
    expect(await releaseRecord('CRM', 'PLAY_PRODUCTION', 'Notes', 'k')).toEqual({
      idempotency_key: 'k',
      distribution: 'MANAGED_GOOGLE_PLAY_PRIVATE',
      organizations: ['LC0123abcd'],
      release_notes: 'Notes',
    });
    expect(await releaseRecord('DUNCIT', 'APP_REVIEW', '', '')).toEqual({ idempotency_key: '', distribution: 'PUBLIC', organizations: [], release_notes: '' });
  });
});

describe('one production release at a time', () => {
  beforeAll(() => MobileReleaseLockModel.createIndexes());

  it('refuses a second release of the same application until the first gives the lock back', async () => {
    await acquireReleaseLock('CRM', 'ANDROID', 'a', 60_000);
    expect(await isReleaseLocked('CRM', 'ANDROID')).toBe(true);
    await expect(acquireReleaseLock('CRM', 'ANDROID', 'b', 60_000)).rejects.toThrow('Another production release of this application is still processing');
    // Not the same owner twice, either: that is the same build pressed twice.
    await expect(acquireReleaseLock('CRM', 'ANDROID', 'a', 60_000)).rejects.toThrow('still processing');
    await freeReleaseLock('CRM', 'ANDROID', 'b');
    expect(await isReleaseLocked('CRM', 'ANDROID')).toBe(true);
    await freeReleaseLock('CRM', 'ANDROID', 'a');
    expect(await isReleaseLocked('CRM', 'ANDROID')).toBe(false);
    await expect(acquireReleaseLock('CRM', 'ANDROID', 'b', 60_000)).resolves.toBeUndefined();
  });

  it('holds back neither the other application nor the other platform', async () => {
    await acquireReleaseLock('CRM', 'ANDROID', 'a', 60_000);
    await expect(acquireReleaseLock('DUNCIT', 'ANDROID', 'b', 60_000)).resolves.toBeUndefined();
    await expect(acquireReleaseLock('CRM', 'IOS', 'c', 60_000)).resolves.toBeUndefined();
  });

  it('is taken over once it has expired: the server that held it is gone', async () => {
    await acquireReleaseLock('CRM', 'IOS', 'dead', -1);
    expect(await isReleaseLocked('CRM', 'IOS')).toBe(false);
    await expect(acquireReleaseLock('CRM', 'IOS', 'next', 60_000)).resolves.toBeUndefined();
  });

  it('passes on a database error as it is, and only logs a lock it could not give back', async () => {
    jest.spyOn(MobileReleaseLockModel, 'findOneAndUpdate').mockRejectedValueOnce(new Error('mongo down'));
    await expect(acquireReleaseLock('CRM', 'IOS', 'a', 60_000)).rejects.toThrow('mongo down');
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
    jest.spyOn(MobileReleaseLockModel, 'deleteOne').mockRejectedValueOnce(new Error('mongo down'));
    await expect(freeReleaseLock('CRM', 'IOS', 'a')).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('mobileApp', 'releaseLock', expect.objectContaining({ app: 'CRM', platform: 'IOS' }));
    error.mockRestore();
  });
});
