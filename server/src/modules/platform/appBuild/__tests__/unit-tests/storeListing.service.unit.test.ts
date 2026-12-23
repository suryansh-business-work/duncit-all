import {
  LISTING_LIMITS,
  appStoreCategories,
  getStoreListing,
  pubStoreListing,
  publicAppScreenshots,
  requireAppleListing,
  requirePlayListing,
  updateStoreListing,
} from '../../storeListing.service';
import { openDemoPassword, sealDemoPassword } from '../../storeListing.secret';
import { StoreListingModel } from '../../storeListing.model';
import { ascToken } from '../../appStoreConnect.gateway';
import { listCategories } from '../../ascListing.gateway';
import { readAscConfig } from '../../iosSigning.service';
import { logs } from '@observability/log';

jest.mock('@modules/platform/mobileApp/mobileApp.audit', () => ({ recordMobileAudit: jest.fn() }));
jest.mock('../../storeListing.model', () => ({ StoreListingModel: { findOneAndUpdate: jest.fn(), findOne: jest.fn(), find: jest.fn() } }));
jest.mock('../../appStoreConnect.gateway', () => ({ ascToken: jest.fn() }));
jest.mock('../../ascListing.gateway', () => ({ listCategories: jest.fn() }));
jest.mock('../../iosSigning.service', () => ({ readAscConfig: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));

/** A listing document: plain fields plus mongoose's `set` and `save`. */
function fakeDoc(over: Record<string, unknown> = {}) {
  const doc: Record<string, any> = {
    locale: 'en-US', copyright: '', description: '', website_screenshots: [], demo_account_required: false, ...over,
    set(field: string, value: unknown) {
      doc[field] = value;
    },
    save: jest.fn().mockResolvedValue(undefined),
  };
  return doc as any;
}
const withDoc = (doc: unknown) => (StoreListingModel.findOneAndUpdate as jest.Mock).mockResolvedValue(doc);
const vaultKeys = process.env.SIMULATOR_VAULT_KEYS;
beforeAll(() => {
  process.env.SIMULATOR_VAULT_KEYS = Buffer.alloc(32, 7).toString('base64');
});
afterAll(() => {
  if (vaultKeys === undefined) delete process.env.SIMULATOR_VAULT_KEYS;
  else process.env.SIMULATOR_VAULT_KEYS = vaultKeys;
});
beforeEach(() => (StoreListingModel.find as jest.Mock).mockResolvedValue([]));
const rejection = (code = 'BAD_USER_INPUT') => ({ extensions: { code } });

describe('getStoreListing', () => {
  it('upserts the singleton so the first ask creates it empty', async () => {
    const doc = fakeDoc();
    withDoc(doc);
    await expect(getStoreListing()).resolves.toBe(doc);
    expect(StoreListingModel.findOneAndUpdate).toHaveBeenCalledWith(
      { singleton_key: 'store_listing' },
      { $setOnInsert: { singleton_key: 'store_listing' } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  });
});

describe('publicAppScreenshots', () => {
  const lean = (value: unknown) =>
    (StoreListingModel.findOne as jest.Mock).mockReturnValue({ select: () => ({ lean: () => Promise.resolve(value) }) });

  it('returns only https urls', async () => {
    lean({ website_screenshots: ['https://a/1.png', 'http://a/2.png', 'not a url', 'https://b/3.png'] });
    await expect(publicAppScreenshots()).resolves.toEqual(['https://a/1.png', 'https://b/3.png']);
    expect(StoreListingModel.findOne).toHaveBeenCalledWith({ singleton_key: 'store_listing' });
  });

  it('is empty when there is no listing or no screenshots', async () => {
    lean(null);
    await expect(publicAppScreenshots()).resolves.toEqual([]);
    lean({});
    await expect(publicAppScreenshots()).resolves.toEqual([]);
  });
});

describe('updateStoreListing: text fields', () => {
  it('trims and stores sent fields, leaves unsent ones, defaults locale and records who saved', async () => {
    const doc = fakeDoc({ locale: '', name: 'Old', subtitle: 'Keep' });
    withDoc(doc);
    const saved = await updateStoreListing({ name: '  Duncit  ', whats_new: 5, description: { x: 1 } }, 'admin@duncit.com');
    expect(saved).toBe(doc);
    expect(doc).toMatchObject({ name: 'Duncit', whats_new: '5', description: '', subtitle: 'Keep', locale: 'en-US', updated_by: 'admin@duncit.com' });
    expect(doc.save).toHaveBeenCalledTimes(1);
    expect(logs.server.warn).toHaveBeenCalledWith('appBuild', 'storeListingSaved', { by: 'admin@duncit.com', app: 'DUNCIT', platform: '' });
  });

  it('keeps an existing locale', async () => {
    const doc = fakeDoc({ locale: 'en-GB' });
    withDoc(doc);
    await updateStoreListing({}, 'a');
    expect(doc.locale).toBe('en-GB');
  });

  it('accepts a value exactly at the limit and refuses one over it, saving nothing', async () => {
    const doc = fakeDoc();
    withDoc(doc);
    await updateStoreListing({ name: 'x'.repeat(LISTING_LIMITS.name) }, 'a');
    expect(doc.save).toHaveBeenCalledTimes(1);
    await expect(updateStoreListing({ subtitle: 'x'.repeat(31) }, 'a')).rejects.toMatchObject({
      message: 'subtitle is 31 characters; the stores allow 30.', ...rejection(),
    });
    expect(doc.save).toHaveBeenCalledTimes(1);
  });

  it('keeps the promotional text to the 170 characters Apple allows', async () => {
    const doc = fakeDoc();
    withDoc(doc);
    await updateStoreListing({ promotional_text: 'x'.repeat(LISTING_LIMITS.promotional_text) }, 'a');
    expect(doc.promotional_text).toHaveLength(170);
    await expect(updateStoreListing({ promotional_text: 'x'.repeat(171) }, 'a')).rejects.toMatchObject({
      message: 'promotional_text is 171 characters; the stores allow 170.', ...rejection(),
    });
  });

  it.each(['visit https://duncit.com', 'www.duncit.com', '2026 duncit.com', 'http://x'])('refuses a copyright carrying a web address (%s)', async (copyright) => {
    withDoc(fakeDoc());
    await expect(updateStoreListing({ copyright }, 'a')).rejects.toMatchObject({
      message: expect.stringContaining('copyright must not contain a URL'), ...rejection(),
    });
  });

  it('accepts a plain copyright line', async () => {
    const doc = fakeDoc();
    withDoc(doc);
    await updateStoreListing({ copyright: '2026 Duncit' }, 'a');
    expect(doc.copyright).toBe('2026 Duncit');
  });
});

describe('updateStoreListing: urls, lists and plain fields', () => {
  it('requires https for link fields, allows clearing them', async () => {
    const doc = fakeDoc({ support_url: 'https://old' });
    withDoc(doc);
    await updateStoreListing({ privacy_policy_url: ' https://p.example ', support_url: '   ' }, 'a');
    expect(doc).toMatchObject({ privacy_policy_url: 'https://p.example', support_url: '' });
    await expect(updateStoreListing({ marketing_url: 'http://insecure' }, 'a')).rejects.toMatchObject({
      message: 'marketing_url must be an https URL.', ...rejection(),
    });
    await expect(updateStoreListing({ android_icon: 'nonsense' }, 'a')).rejects.toMatchObject(rejection());
  });

  it('stores cleaned image lists, dropping blanks and nulls', async () => {
    const doc = fakeDoc();
    withDoc(doc);
    await updateStoreListing({ iphone_screenshots: [' https://a/1.png ', '', null, 'https://a/2.png'] }, 'a');
    expect(doc.iphone_screenshots).toEqual(['https://a/1.png', 'https://a/2.png']);
  });

  it('refuses a list that is not a list, holds a non-https item, or is over the store cap', async () => {
    withDoc(fakeDoc());
    await expect(updateStoreListing({ ipad_screenshots: 'x' }, 'a')).rejects.toMatchObject({
      message: 'ipad_screenshots must be a list of image URLs.', ...rejection(),
    });
    await expect(updateStoreListing({ ipad_screenshots: ['http://x/1.png'] }, 'a')).rejects.toMatchObject({
      message: 'ipad_screenshots holds something that is not an https URL: http://x/1.png',
    });
    const eleven = Array.from({ length: 11 }, (_, i) => `https://a/${i}.png`);
    await expect(updateStoreListing({ iphone_screenshots: eleven }, 'a')).rejects.toMatchObject({
      message: 'iphone_screenshots has 11 images; the store allows 10.',
    });
  });

  it('caps the android and website lists at eight, the iOS lists at ten', async () => {
    const doc = fakeDoc();
    withDoc(doc);
    const nine = Array.from({ length: 9 }, (_, i) => `https://a/${i}.png`);
    await expect(updateStoreListing({ android_phone_screenshots: nine }, 'a')).rejects.toMatchObject({
      message: 'android_phone_screenshots has 9 images; the store allows 8.',
    });
    await expect(updateStoreListing({ website_screenshots: nine }, 'a')).rejects.toMatchObject({
      message: 'website_screenshots has 9 images; the store allows 8.',
    });
    await updateStoreListing({ ipad_screenshots: nine }, 'a');
    expect(doc.ipad_screenshots).toHaveLength(9);
  });

  it('stores plain fields as trimmed text and the demo-account flag as a boolean', async () => {
    const doc = fakeDoc();
    withDoc(doc);
    await updateStoreListing({ contact_email: ' a@b.com ', review_first_name: 12, demo_account_required: 'yes' }, 'a');
    expect(doc).toMatchObject({ contact_email: 'a@b.com', review_first_name: '12', demo_account_required: true });
    await updateStoreListing({ demo_account_required: 0 }, 'a');
    expect(doc.demo_account_required).toBe(false);
  });

  it('saves the review phone without spaces and refuses one Apple would refuse at submit', async () => {
    const doc = fakeDoc();
    withDoc(doc);
    await updateStoreListing({ contact_phone: '+91 98765-43210' }, 'a');
    expect(doc.contact_phone).toBe('+919876543210');
    await expect(updateStoreListing({ contact_phone: '98765 43210' }, 'a')).rejects.toMatchObject({
      message: 'contact_phone must be written as +<country code><number>, for example +919876543210.',
    });
    expect(doc.contact_phone).toBe('+919876543210');
    await updateStoreListing({ contact_phone: '  ' }, 'a');
    expect(doc.contact_phone).toBe('');
  });

  it('refuses a review contact email that is not an address, and lets it be cleared', async () => {
    const doc = fakeDoc();
    withDoc(doc);
    await expect(updateStoreListing({ contact_email: 'not-an-address' }, 'a')).rejects.toMatchObject({
      message: 'contact_email must be an email address.',
    });
    expect(doc.contact_email).not.toBe('not-an-address');
    await updateStoreListing({ contact_email: '' }, 'a');
    expect(doc.contact_email).toBe('');
  });

  it('seals the reviewer password, and keeps it when a save sends it blank', async () => {
    const doc = fakeDoc();
    withDoc(doc);
    await updateStoreListing({ demo_account_name: 'rev', demo_account_password: ' s3cret ' }, 'a');
    const sealed = doc.demo_account_password as string;
    expect(sealed).not.toContain('s3cret');
    expect(openDemoPassword(sealed)).toBe('s3cret');
    await updateStoreListing({ demo_account_name: 'rev', demo_account_password: '' }, 'a');
    expect(doc.demo_account_password).toBe(sealed);
    await updateStoreListing({ name: 'Duncit' }, 'a');
    expect(doc.demo_account_password).toBe(sealed);
  });

  it('removes the password with the account it belongs to', async () => {
    const doc = fakeDoc({ demo_account_password: sealDemoPassword('s3cret') });
    withDoc(doc);
    await updateStoreListing({ demo_account_name: '', demo_account_password: '' }, 'a');
    expect(doc.demo_account_password).toBe('');
  });

  it('seals a password saved in the clear the next time its listing is saved', async () => {
    const doc = fakeDoc({ demo_account_name: 'rev', demo_account_password: 'plain-pw' });
    withDoc(doc);
    await updateStoreListing({ name: 'Duncit' }, 'a');
    expect(doc.demo_account_password).not.toBe('plain-pw');
    expect(openDemoPassword(doc.demo_account_password as string)).toBe('plain-pw');
  });

  it('hands a push the password of a listing not saved since passwords were sealed', () => {
    expect(openDemoPassword('plain-pw')).toBe('plain-pw');
    expect(openDemoPassword('')).toBe('');
  });

  it('refuses a sealed password that was altered rather than sending it to Apple', () => {
    const sealed = sealDemoPassword('s3cret');
    expect(() => openDemoPassword(`${sealed.slice(0, -4)}AAAA`)).toThrow('could not be opened');
  });
});

describe('pubStoreListing', () => {
  it('maps every field, defaulting the locale, lists and update time', () => {
    const out = pubStoreListing({ name: 'N', updated_by: 'u' } as never);
    expect(out).toMatchObject({
      locale: 'en-US', name: 'N', updated_by: 'u', updated_at: null,
      iphone_screenshots: [], ipad_screenshots: [], android_phone_screenshots: [],
      android_tablet_7_screenshots: [], android_tablet_10_screenshots: [], website_screenshots: [],
    });
  });

  it('keeps stored lists, locale and the ISO update time', () => {
    const out = pubStoreListing({
      locale: 'en-GB', iphone_screenshots: ['https://a'], demo_account_password: 'pw', updated_at: new Date('2026-01-02T03:04:05Z'),
    } as never);
    expect(out).toMatchObject({ locale: 'en-GB', iphone_screenshots: ['https://a'], updated_at: '2026-01-02T03:04:05.000Z' });
  });

  it('says whether a reviewer password is saved, and never what it is', () => {
    const saved = pubStoreListing({ demo_account_password: 'reviewer-pw' } as never);
    expect(saved).toMatchObject({ demo_account_password: '', has_demo_password: true });
    expect(JSON.stringify(saved)).not.toContain('reviewer-pw');
    expect(pubStoreListing({ demo_account_password: '' } as never).has_demo_password).toBe(false);
  });
});

describe('appStoreCategories', () => {
  it('is empty until the App Store Connect key is configured', async () => {
    (readAscConfig as jest.Mock).mockResolvedValue(null);
    await expect(appStoreCategories()).resolves.toEqual([]);
    expect(listCategories).not.toHaveBeenCalled();
  });

  it('lists categories with a token built from the configured credentials', async () => {
    (readAscConfig as jest.Mock).mockResolvedValue({ creds: { key: 'k' } });
    (ascToken as jest.Mock).mockReturnValue('jwt');
    (listCategories as jest.Mock).mockResolvedValue(['GAMES']);
    await expect(appStoreCategories()).resolves.toEqual(['GAMES']);
    expect(ascToken).toHaveBeenCalledWith({ key: 'k' });
    expect(listCategories).toHaveBeenCalledWith('jwt');
  });
});

describe('requireAppleListing', () => {
  const complete = () => ({
    name: 'N', description: 'D', privacy_policy_url: 'https://p', support_url: 'https://s', copyright: '2026 Duncit',
    primary_category: 'LIFESTYLE', contact_email: 'a@b.com', contact_phone: '+1', review_first_name: 'A', review_last_name: 'B',
    iphone_screenshots: ['https://i'], ipad_screenshots: ['https://p'], demo_account_required: false,
  });

  it('returns a complete listing', () => {
    const doc = complete();
    expect(requireAppleListing(doc as never)).toBe(doc);
  });

  it('names every empty required field, treating whitespace as empty', () => {
    expect(() => requireAppleListing({ name: '   ', demo_account_required: false } as never)).toThrow(
      'Store Listing is missing what the App Store needs: name, description, privacy policy URL, support URL, copyright, primary category, contact email, contact phone, review contact first name, review contact last name, iPhone screenshots, iPad screenshots. Fill it in Tech → Mobile Applications → Store Listing.'
    );
  });

  it('asks for the demo account when App Review needs one and it is incomplete', () => {
    const base = { ...complete(), demo_account_required: true };
    expect(() => requireAppleListing({ ...base, demo_account_name: 'x' } as never)).toThrow('demo account (or untick');
    expect(() => requireAppleListing({ ...base, demo_account_password: 'x' } as never)).toThrow('demo account (or untick');
    expect(requireAppleListing({ ...base, demo_account_name: 'x', demo_account_password: 'y' } as never)).toBeTruthy();
  });

  it('asks for no iPad screenshots from an app that does not run on iPad', () => {
    const doc = { ...complete(), ipad_screenshots: [] };
    expect(requireAppleListing(doc as never, false)).toBe(doc);
    expect(() => requireAppleListing(doc as never, true)).toThrow('iPad screenshots');
  });

  it('refuses a stored copyright that carries a web address', () => {
    expect(() => requireAppleListing({ ...complete(), copyright: '2026 duncit.com' } as never)).toThrow('copyright must not contain a URL');
  });
});

describe('requirePlayListing', () => {
  const complete = () => ({
    name: 'N', short_description: 's', description: 'd', contact_email: 'a@b.com',
    android_phone_screenshots: ['https://1', 'https://2'], android_feature_graphic: 'https://f', android_icon: 'https://i',
  });

  it('returns a complete listing', () => {
    const doc = complete();
    expect(requirePlayListing(doc as never)).toBe(doc);
  });

  it('names every missing field, and wants at least two phone screenshots', () => {
    expect(() => requirePlayListing({} as never)).toThrow(
      'Store Listing is missing what Google Play needs: name, short description, description, contact email, at least 2 Android phone screenshots, feature graphic, app icon.'
    );
    expect(() => requirePlayListing({ ...complete(), android_phone_screenshots: ['https://1'] } as never)).toThrow('at least 2 Android phone screenshots');
  });
});
