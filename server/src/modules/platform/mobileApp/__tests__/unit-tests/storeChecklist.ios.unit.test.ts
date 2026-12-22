jest.mock('@modules/platform/appBuild/appStoreConnect.gateway', () => ({ ascToken: jest.fn(() => 'asc-token'), findApp: jest.fn() }));
jest.mock('@modules/platform/appBuild/ascReadiness.gateway', () => ({ readAgeRating: jest.fn(), readAttachedBuild: jest.fn(), readBuildIcon: jest.fn() }));
jest.mock('@modules/platform/appBuild/iosSigning.service', () => ({ readAscConfig: jest.fn() }));
jest.mock('@modules/platform/appBuild/ascAvailability.gateway', () => ({ readAppAvailability: jest.fn(), matchesTarget: jest.fn() }));

import { ascToken, findApp } from '@modules/platform/appBuild/appStoreConnect.gateway';
import { readAgeRating, readAttachedBuild, readBuildIcon } from '@modules/platform/appBuild/ascReadiness.gateway';
import { readAscConfig } from '@modules/platform/appBuild/iosSigning.service';
import { matchesTarget, readAppAvailability } from '@modules/platform/appBuild/ascAvailability.gateway';
import { customAppItem, iosAscItems } from '../../storeChecklist.ios';

const build = { version: '1.88.44' };
const item = (items: { key: string }[], key: string) => items.find((i) => i.key === key);
const connect = () => (readAscConfig as jest.Mock).mockResolvedValue({ creds: { issuerId: 'i', keyId: 'k', privateKey: 'p' }, bundleId: 'com.duncit.mobile' });

beforeEach(() => {
  jest.resetAllMocks();
  connect();
  (ascToken as jest.Mock).mockReturnValue('asc-token');
  (findApp as jest.Mock).mockResolvedValue({ id: 'app-1', name: 'Duncit' });
  (readAttachedBuild as jest.Mock).mockResolvedValue('ATTACHED');
  (readBuildIcon as jest.Mock).mockResolvedValue('YES');
  (readAgeRating as jest.Mock).mockResolvedValue('SET');
  (readAppAvailability as jest.Mock).mockResolvedValue({ id: 'av1', territories: [{ id: 't1', territory: 'IND', available: true }] });
  (matchesTarget as jest.Mock).mockReturnValue(true);
});

describe('what App Store Connect says', () => {
  it('passes a build that is attached, has an icon and an answered age rating', async () => {
    const items = await iosAscItems('DUNCIT', build as never, 'INDIA');
    expect(items.map((i) => [i.key, i.status])).toEqual([
      ['ios_build', 'PASS'],
      ['ios_icon', 'PASS'],
      ['ios_age_rating', 'PASS'],
      ['ios_countries', 'PASS'],
    ]);
    expect(readBuildIcon).toHaveBeenCalledWith('asc-token', 'app-1', '1.88.44');
  });

  it('only warns while the version has no build or no open version: releasing makes both', async () => {
    (readAttachedBuild as jest.Mock).mockResolvedValueOnce('NO_BUILD');
    expect(item(await iosAscItems('DUNCIT', build as never, 'INDIA'), 'ios_build')).toMatchObject({ status: 'WARN', detail: 'The open version has no build yet.' });
    (readAttachedBuild as jest.Mock).mockResolvedValueOnce('NO_VERSION');
    expect(item(await iosAscItems('DUNCIT', build as never, 'INDIA'), 'ios_build')).toMatchObject({ status: 'WARN', detail: 'There is no open App Store version yet.' });
  });

  it('blocks a build without an icon, and warns when Apple holds no build to read it from', async () => {
    (readBuildIcon as jest.Mock).mockResolvedValueOnce('NO');
    expect(item(await iosAscItems('DUNCIT', build as never, 'INDIA'), 'ios_icon')).toMatchObject({ status: 'BLOCK', detail: 'The newest uploaded build has no app icon.' });
    (readBuildIcon as jest.Mock).mockResolvedValueOnce('NO_BUILD');
    expect(item(await iosAscItems('DUNCIT', build as never, 'INDIA'), 'ios_icon')).toMatchObject({ status: 'WARN' });
    expect((await iosAscItems('DUNCIT', undefined, 'INDIA')).find((i) => i.key === 'ios_icon')).toMatchObject({
      status: 'WARN',
      detail: 'Not checked: there is no build to read the icon of.',
    });
  });

  it('blocks an unanswered age rating and warns when Apple did not say', async () => {
    (readAgeRating as jest.Mock).mockResolvedValueOnce('UNSET');
    expect(item(await iosAscItems('DUNCIT', build as never, 'INDIA'), 'ios_age_rating')).toMatchObject({
      status: 'BLOCK',
      fix: expect.stringContaining('Age Rating'),
    });
    (readAgeRating as jest.Mock).mockResolvedValueOnce('UNKNOWN');
    expect(item(await iosAscItems('DUNCIT', build as never, 'INDIA'), 'ios_age_rating')?.status).toBe('WARN');
  });

  it('turns a failed read into a warning that carries Apple’s words, for that one item only', async () => {
    (readAgeRating as jest.Mock).mockRejectedValueOnce(new Error('HTTP 403: forbidden'));
    (readBuildIcon as jest.Mock).mockRejectedValueOnce('boom');
    const items = await iosAscItems('DUNCIT', build as never, 'INDIA');
    expect(item(items, 'ios_age_rating')).toMatchObject({ status: 'WARN', detail: 'Could not be read from App Store Connect: HTTP 403: forbidden' });
    expect(item(items, 'ios_icon')?.detail).toBe('Could not be read from App Store Connect: boom');
    expect(item(items, 'ios_build')?.status).toBe('PASS');
  });

  it('warns on all four when the store is not connected, has no app record or cannot be reached', async () => {
    (readAscConfig as jest.Mock).mockResolvedValueOnce(null);
    expect((await iosAscItems('CRM', build as never, 'INDIA')).map((i) => [i.status, i.detail])).toEqual(
      Array(4).fill(['WARN', 'Not checked: App Store Connect is not connected for Duncit CRM.'])
    );
    (findApp as jest.Mock).mockResolvedValueOnce(null);
    expect((await iosAscItems('DUNCIT', build as never, 'INDIA'))[0].detail).toBe('Not checked: App Store Connect has no app record for com.duncit.mobile yet.');
    (findApp as jest.Mock).mockRejectedValueOnce(new Error('HTTP 401'));
    expect((await iosAscItems('DUNCIT', build as never, 'INDIA'))[2]).toMatchObject({ status: 'WARN', detail: 'Not checked: HTTP 401' });
    (findApp as jest.Mock).mockRejectedValueOnce('down');
    expect((await iosAscItems('DUNCIT', build as never, 'INDIA'))[1].detail).toBe('Not checked: down');
  });
});

describe('where the App Store sells the app', () => {
  const countries = async (target: 'INDIA' | 'GLOBAL' = 'INDIA') => item(await iosAscItems('DUNCIT', build as never, target), 'ios_countries');

  it('passes when it matches the saved Availability', async () => {
    expect(await countries()).toMatchObject({ status: 'PASS', detail: 'Sold in India only.' });
    expect(matchesTarget).toHaveBeenCalledWith(expect.objectContaining({ id: 'av1' }), 'INDIA');
    expect(await countries('GLOBAL')).toMatchObject({ detail: 'Sold in Global.' });
  });

  it('warns, with what the release will change, when it differs', async () => {
    (readAppAvailability as jest.Mock).mockResolvedValue({
      id: 'av1',
      territories: [{ id: 't1', territory: 'IND', available: true }, { id: 't2', territory: 'USA', available: true }, { id: 't3', territory: 'FRA', available: false }],
    });
    (matchesTarget as jest.Mock).mockReturnValue(false);
    expect(await countries()).toMatchObject({
      status: 'WARN',
      detail: 'Sold in 2 of 3 countries; Availability is India only.',
      fix: expect.stringContaining('Releasing changes the App Store to India only.'),
    });
  });

  it('warns that releasing will set the countries when the app has none yet', async () => {
    (readAppAvailability as jest.Mock).mockResolvedValue({ id: '', territories: [] });
    expect(await countries('GLOBAL')).toMatchObject({ status: 'WARN', fix: 'Releasing sets them to Global, the Availability saved for this app.' });
  });
});

describe('Custom App distribution', () => {
  const state = (over: Record<string, unknown> = {}) => ({
    organizations: [{ organization_id: 'ABM1234', name: 'Duncit', description: '' }],
    enrollment_status: 'CONFIRMED',
    distribution_status: 'CONFIRMED',
    management_status: 'NOT_STARTED',
    confirmed_at: new Date(),
    public_check: { visible: 'NO', detail: '', checked_at: null },
    ...over,
  });

  it('has nothing to say for a public app', () => {
    expect(customAppItem('DUNCIT', state() as never)).toEqual([]);
  });

  it('passes once a person confirmed it', () => {
    expect(customAppItem('CRM', state() as never)).toEqual([{ key: 'ios_custom_app', status: 'PASS', detail: 'Duncit' }]);
    expect(customAppItem('CRM', state({ organizations: [{ organization_id: 'ABM1234', name: '', description: '' }] }) as never)[0].detail).toBe('ABM1234');
  });

  it('blocks while the store shows a public page, no organization is set, or the setup is unconfirmed', () => {
    expect(customAppItem('CRM', state({ public_check: { visible: 'YES', detail: '', checked_at: null } }) as never)[0]).toMatchObject({ status: 'BLOCK', detail: expect.stringContaining('public page') });
    expect(customAppItem('CRM', state({ organizations: [] }) as never)[0]).toMatchObject({ status: 'BLOCK', fix: 'Add the organization ID in Settings → Distribution.' });
    expect(customAppItem('CRM', state({ distribution_status: 'NOT_STARTED' }) as never)[0]).toMatchObject({
      status: 'BLOCK',
      detail: 'Still to confirm: the private distribution setting.',
    });
    expect(customAppItem('CRM', state({ confirmed_at: null }) as never)[0].detail).toBe('Still to confirm: the private distribution.');
  });
});
