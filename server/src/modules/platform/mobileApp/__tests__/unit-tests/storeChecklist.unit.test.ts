jest.mock('@modules/platform/appBuild/storeListing.service', () => ({ getStoreListing: jest.fn() }));
jest.mock('@modules/platform/appBuild/storeRelease.service', () => ({ latestReleasableBuild: jest.fn() }));
jest.mock('../../installs/storePresence', () => ({ storePresence: jest.fn() }));
jest.mock('../../mobileApp.state', () => ({ mobileAppState: jest.fn() }));
jest.mock('../../storeChecklist.android', () => ({ androidCountriesItem: jest.fn(), androidDeclarationItems: jest.fn(), readAabFacts: jest.fn() }));
jest.mock('../../storeChecklist.ios', () => ({ customAppItem: jest.fn(), iosAscItems: jest.fn() }));
jest.mock('../../storeChecklist.listing', () => ({ androidListingItems: jest.fn(), iosListingItems: jest.fn() }));

import { getStoreListing } from '@modules/platform/appBuild/storeListing.service';
import { latestReleasableBuild } from '@modules/platform/appBuild/storeRelease.service';
import { storePresence } from '../../installs/storePresence';
import { mobileAppState } from '../../mobileApp.state';
import { androidCountriesItem, androidDeclarationItems, readAabFacts } from '../../storeChecklist.android';
import { customAppItem, iosAscItems } from '../../storeChecklist.ios';
import { androidListingItems, iosListingItems } from '../../storeChecklist.listing';
import { checklistPolicyItems, storeChecklist } from '../../storeChecklist';

const pass = (key: string) => ({ key, status: 'PASS' as const, detail: '' });
const block = (key: string) => ({ key, status: 'BLOCK' as const, detail: 'no', fix: 'fix it' });
const NOW = new Date('2026-12-20T00:00:00Z');
const newest = { app: 'CRM', platform: 'ANDROID', build_no: 'DUN-BLD-9', version: '2.1.0', artifacts: [] };

beforeEach(() => {
  jest.resetAllMocks();
  (getStoreListing as jest.Mock).mockResolvedValue({ listing: true });
  (latestReleasableBuild as jest.Mock).mockResolvedValue(newest);
  (mobileAppState as jest.Mock).mockResolvedValue({ availability: 'INDIA', declarations: { content_rating_at: NOW, data_safety_at: null, ad_id: 'NONE', recorded_by: 'ops' } });
  (storePresence as jest.Mock).mockResolvedValue({ live: [{}] });
  (readAabFacts as jest.Mock).mockResolvedValue({ report: null, why: 'x' });
  (androidListingItems as jest.Mock).mockReturnValue([pass('android_text')]);
  (androidDeclarationItems as jest.Mock).mockReturnValue([pass('android_16kb')]);
  (androidCountriesItem as jest.Mock).mockResolvedValue(pass('android_countries'));
  (iosListingItems as jest.Mock).mockReturnValue([pass('ios_text')]);
  (iosAscItems as jest.Mock).mockResolvedValue([pass('ios_build')]);
  (customAppItem as jest.Mock).mockReturnValue([pass('ios_custom_app')]);
});

describe('storeChecklist for Android', () => {
  it('checks the newest releasable build’s bundle with what a person recorded and whether the app is live', async () => {
    const result = await storeChecklist('CRM', 'ANDROID');
    expect(readAabFacts).toHaveBeenCalledWith(newest);
    expect(androidCountriesItem).toHaveBeenCalledWith('CRM', 'INDIA');
    expect(androidDeclarationItems).toHaveBeenCalledWith(
      { content_rating_at: NOW, data_safety_at: null, ad_id: 'NONE' },
      true,
      { report: null, why: 'x' }
    );
    expect(result).toEqual({
      app: 'CRM',
      platform: 'ANDROID',
      build_no: 'DUN-BLD-9',
      version: '2.1.0',
      items: [pass('android_text'), pass('android_16kb'), pass('android_countries')],
      can_submit: true,
      declarations: { content_rating_at: NOW, data_safety_at: null, ad_id: 'NONE' },
    });
  });

  it('is not live while Google Play shows nothing, and cannot submit while any item blocks', async () => {
    (storePresence as jest.Mock).mockResolvedValue({ live: [] });
    (androidListingItems as jest.Mock).mockReturnValue([block('android_text')]);
    const result = await storeChecklist('CRM', 'ANDROID');
    expect(androidDeclarationItems).toHaveBeenCalledWith(expect.anything(), false, expect.anything());
    expect(result.can_submit).toBe(false);
  });

  it('still answers, without a build, while the app has none yet', async () => {
    (latestReleasableBuild as jest.Mock).mockRejectedValue(new Error('no build'));
    const result = await storeChecklist('CRM', 'ANDROID');
    expect(readAabFacts).toHaveBeenCalledWith(undefined);
    expect(result).toMatchObject({ build_no: '', version: '' });
  });
});

describe('storeChecklist for iOS', () => {
  it('joins the listing, App Store Connect and the Custom App items, and has no declarations', async () => {
    (latestReleasableBuild as jest.Mock).mockResolvedValue({ ...newest, platform: 'IOS' });
    const result = await storeChecklist('CRM', 'IOS');
    expect(latestReleasableBuild).toHaveBeenCalledWith('CRM', 'APP_STORE');
    expect(iosListingItems).toHaveBeenCalledWith({ listing: true }, false);
    expect(iosAscItems).toHaveBeenCalledWith('CRM', expect.objectContaining({ version: '2.1.0' }), 'INDIA');
    expect(result.items.map((item) => item.key)).toEqual(['ios_text', 'ios_build', 'ios_custom_app']);
    expect(result.declarations).toBeNull();
  });

  it('uses each app’s own tablet setting', async () => {
    await storeChecklist('DUNCIT', 'IOS');
    expect(iosListingItems).toHaveBeenCalledWith({ listing: true }, true);
  });
});

describe('checklistPolicyItems', () => {
  it('checks the very build being released and leaves out Custom App, which has its own check', async () => {
    const build = { ...newest, app: 'CRM', platform: 'IOS' } as never;
    (iosAscItems as jest.Mock).mockResolvedValue([block('ios_age_rating')]);
    const items = await checklistPolicyItems(build);
    expect(latestReleasableBuild).not.toHaveBeenCalled();
    expect(iosAscItems).toHaveBeenCalledWith('CRM', build, 'INDIA');
    expect(items.map((item) => item.key)).toEqual(['ios_text', 'ios_age_rating']);
  });
});
