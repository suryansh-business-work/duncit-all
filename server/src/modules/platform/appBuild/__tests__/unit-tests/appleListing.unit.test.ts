import { appleListingOf, writeAppleAppInfo, writeAppleVersionListing } from '../../appleListing';
import * as listings from '../../ascListing.gateway';
import { upsertReviewDetail } from '../../ascReview.gateway';
import { syncScreenshotSet } from '../../ascScreenshots.gateway';
import { fetchStoreAssets } from '../../storeAssets';
import { sealDemoPassword } from '../../storeListing.secret';
import type { IStoreListing } from '../../storeListing.model';

jest.mock('../../ascListing.gateway', () => ({
  upsertAppInfoLocalization: jest.fn(),
  setPrimaryCategory: jest.fn(),
  upsertVersionLocalization: jest.fn(),
}));
jest.mock('../../ascReview.gateway', () => ({ upsertReviewDetail: jest.fn() }));
jest.mock('../../ascScreenshots.gateway', () => ({ syncScreenshotSet: jest.fn() }));
jest.mock('../../storeAssets', () => ({ fetchStoreAssets: jest.fn() }));

const vaultKeys = process.env.SIMULATOR_VAULT_KEYS;
beforeAll(() => {
  process.env.SIMULATOR_VAULT_KEYS = Buffer.alloc(32, 7).toString('base64');
});
afterAll(() => {
  if (vaultKeys === undefined) delete process.env.SIMULATOR_VAULT_KEYS;
  else process.env.SIMULATOR_VAULT_KEYS = vaultKeys;
});

const doc = (over: Partial<IStoreListing> = {}) =>
  ({
    locale: 'en-GB',
    name: 'Club Admin Studio',
    subtitle: 'Run your clubs',
    privacy_policy_url: 'https://duncit.com/privacy',
    primary_category: 'SOCIAL_NETWORKING',
    copyright: '2026 Duncit',
    description: 'Clubs, pods and Auto Pods.',
    keywords: 'clubs',
    whats_new: 'Faster',
    promotional_text: 'New pods every week',
    support_url: 'https://duncit.com/support',
    marketing_url: 'https://duncit.com',
    review_first_name: 'Ops',
    review_last_name: 'Team',
    contact_email: 'ops@duncit.com',
    contact_phone: '+910000000000',
    demo_account_name: 'reviewer',
    demo_account_password: sealDemoPassword('secret-pass'),
    demo_account_required: true,
    review_notes: 'Sign in with the demo account',
    iphone_screenshots: ['https://img.test/i1.png'],
    ipad_screenshots: [],
    ...over,
  }) as IStoreListing;

beforeEach(() => {
  (listings.upsertVersionLocalization as jest.Mock).mockResolvedValue('loc-1');
  (fetchStoreAssets as jest.Mock).mockImplementation(async (urls: string[]) => urls.map((url) => ({ url })));
});

describe('appleListingOf', () => {
  it('maps the listing to App Store Connect fields and opens the demo password only here', () => {
    expect(appleListingOf(doc())).toEqual({
      locale: 'en-GB',
      name: 'Club Admin Studio',
      subtitle: 'Run your clubs',
      privacyPolicyUrl: 'https://duncit.com/privacy',
      primaryCategory: 'SOCIAL_NETWORKING',
      copyright: '2026 Duncit',
      description: 'Clubs, pods and Auto Pods.',
      keywords: 'clubs',
      whatsNew: 'Faster',
      promotionalText: 'New pods every week',
      supportUrl: 'https://duncit.com/support',
      marketingUrl: 'https://duncit.com',
      review: {
        contactFirstName: 'Ops',
        contactLastName: 'Team',
        contactEmail: 'ops@duncit.com',
        contactPhone: '+910000000000',
        demoAccountName: 'reviewer',
        demoAccountPassword: 'secret-pass',
        demoAccountRequired: true,
        notes: 'Sign in with the demo account',
      },
    });
  });

  it('falls back to en-US when the listing has no language', () => {
    expect(appleListingOf(doc({ locale: '' })).locale).toBe('en-US');
  });
});

describe('writeAppleAppInfo', () => {
  it('writes the localization and the category on the app-info record', async () => {
    const listing = appleListingOf(doc());
    await writeAppleAppInfo('t', 'info-1', listing);
    expect(listings.upsertAppInfoLocalization).toHaveBeenCalledWith('t', 'info-1', listing);
    expect(listings.setPrimaryCategory).toHaveBeenCalledWith('t', 'info-1', 'SOCIAL_NETWORKING');
  });
});

describe('writeAppleVersionListing', () => {
  it('leaves "What’s New" out of an app’s first version, and skips iPad when there are no iPad shots', async () => {
    const listing = appleListingOf(doc());
    await writeAppleVersionListing('t', { id: 'v1', first: true }, doc(), listing);
    expect(listings.upsertVersionLocalization).toHaveBeenCalledWith('t', 'v1', { ...listing, whatsNew: '' });
    expect(syncScreenshotSet).toHaveBeenCalledTimes(1);
    expect(syncScreenshotSet).toHaveBeenCalledWith('t', 'loc-1', 'APP_IPHONE_67', [{ url: 'https://img.test/i1.png' }]);
    expect(upsertReviewDetail).toHaveBeenCalledWith('t', 'v1', listing.review);
  });

  it('keeps "What’s New" on a later version and syncs the iPad shots too', async () => {
    const withIpad = doc({ ipad_screenshots: ['https://img.test/p1.png'] });
    const listing = appleListingOf(withIpad);
    await writeAppleVersionListing('t', { id: 'v2', first: false }, withIpad, listing);
    expect(listings.upsertVersionLocalization).toHaveBeenCalledWith('t', 'v2', listing);
    expect(syncScreenshotSet).toHaveBeenCalledWith('t', 'loc-1', 'APP_IPAD_PRO_3GEN_129', [{ url: 'https://img.test/p1.png' }]);
  });
});
