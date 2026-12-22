import type { IStoreListing } from '@modules/platform/appBuild/storeListing.model';
import { androidListingItems, iosListingItems, isInternationalPhone, normalizedPhone } from '../../storeChecklist.listing';

const listing = (over: Partial<IStoreListing> = {}): IStoreListing =>
  ({
    locale: 'en-US',
    name: 'Duncit',
    short_description: 'Meet people',
    description: 'Clubs, pods and more.',
    keywords: 'clubs,pods',
    promotional_text: 'New pods every week',
    copyright: '2026 Duncit',
    primary_category: 'SOCIAL_NETWORKING',
    privacy_policy_url: 'https://duncit.com/privacy',
    support_url: 'https://duncit.com/support',
    marketing_url: 'https://duncit.com',
    contact_email: 'help@duncit.com',
    contact_phone: '+91 98765 43210',
    review_first_name: 'Asha',
    review_last_name: 'Rao',
    demo_account_required: true,
    demo_account_name: 'reviewer',
    demo_account_password: 'sealed-value',
    iphone_screenshots: ['https://img.test/1.png'],
    ipad_screenshots: ['https://img.test/2.png'],
    android_phone_screenshots: ['https://img.test/a.png', 'https://img.test/b.png'],
    android_feature_graphic: 'https://img.test/fg.png',
    android_icon: 'https://img.test/icon.png',
    ...over,
  }) as IStoreListing;

const byKey = (items: { key: string }[], key: string) => items.find((item) => item.key === key);

describe('phone numbers', () => {
  it('reads +<country code><number> after spaces, dashes and brackets are dropped', () => {
    expect(normalizedPhone('+91 (987) 654-3210')).toBe('+919876543210');
    expect(isInternationalPhone('+91 98765 43210')).toBe(true);
  });

  it.each(['9876543210', '+0123456789', '+91', 'call me', ''])('refuses %p', (value) => {
    expect(isInternationalPhone(value)).toBe(false);
  });
});

describe('the App Store items', () => {
  it('passes a complete listing, each item once', () => {
    const items = iosListingItems(listing(), true);
    expect(items.map((item) => item.key)).toEqual([
      'ios_text', 'ios_promo', 'ios_marketing_url', 'ios_screens', 'ios_privacy', 'ios_review_contact', 'ios_review_login',
    ]);
    expect(items.every((item) => item.status === 'PASS')).toBe(true);
  });

  it('blocks on every empty required text field, naming each with where to fix it', () => {
    const items = iosListingItems(
      listing({ name: '', description: ' ', keywords: '', support_url: '', copyright: '', primary_category: '' }),
      false
    );
    expect(byKey(items, 'ios_text')).toEqual({
      key: 'ios_text',
      status: 'BLOCK',
      detail: 'Still empty: name, description, keywords, support URL, copyright, primary category.',
      fix: 'Open Store Listing → Text, fill in name, description, keywords, support URL, copyright, primary category and save.',
    });
  });

  it('only warns about promotional text and the marketing URL, which Apple does not require', () => {
    const items = iosListingItems(listing({ promotional_text: '', marketing_url: '' }), false);
    expect(byKey(items, 'ios_promo')).toMatchObject({ status: 'WARN' });
    expect(byKey(items, 'ios_marketing_url')).toMatchObject({ status: 'WARN' });
    expect(byKey(items, 'ios_promo')?.fix).toContain('promotional text');
    // A listing saved before the field existed has none at all.
    expect(byKey(iosListingItems(listing({ promotional_text: undefined }), false), 'ios_promo')?.status).toBe('WARN');
  });

  it('wants iPhone screenshots always and iPad ones only for an app that runs on iPad', () => {
    const none = listing({ iphone_screenshots: [], ipad_screenshots: [] });
    expect(byKey(iosListingItems(none, false), 'ios_screens')?.detail).toBe('Still empty: iPhone 6.7-inch screenshots.');
    expect(byKey(iosListingItems(none, true), 'ios_screens')?.detail).toBe(
      'Still empty: iPhone 6.7-inch screenshots, iPad 12.9-inch screenshots.'
    );
    expect(byKey(iosListingItems(listing({ ipad_screenshots: [] }), false), 'ios_screens')?.status).toBe('PASS');
    expect(byKey(iosListingItems(listing({ iphone_screenshots: undefined, ipad_screenshots: undefined }), true), 'ios_screens')?.status).toBe('BLOCK');
  });

  it('wants an https privacy policy', () => {
    expect(byKey(iosListingItems(listing({ privacy_policy_url: '' }), false), 'ios_privacy')?.detail).toBe('There is no privacy policy URL.');
    expect(byKey(iosListingItems(listing({ privacy_policy_url: 'http://duncit.com/p' }), false), 'ios_privacy')?.detail).toBe(
      'The privacy policy URL is not an https link.'
    );
    expect(byKey(iosListingItems(listing({ privacy_policy_url: 'not a url' }), false), 'ios_privacy')?.status).toBe('BLOCK');
  });

  it('checks the App Review contact: names, +country phone, valid email', () => {
    const bad = listing({ review_first_name: '', review_last_name: '', contact_phone: '98765', contact_email: 'nope' });
    expect(byKey(iosListingItems(bad, false), 'ios_review_contact')?.detail).toBe(
      'Still empty: contact first name, contact last name, contact phone (write it as +<country code><number>, for example +919876543210), contact email (not a valid address).'
    );
    const blanks = listing({ contact_phone: '', contact_email: '' });
    expect(byKey(iosListingItems(blanks, false), 'ios_review_contact')?.detail).toBe('Still empty: contact phone, contact email.');
  });

  it('wants a demo user name and password only while App Review has to sign in', () => {
    expect(byKey(iosListingItems(listing({ demo_account_required: false, demo_account_name: '', demo_account_password: '' }), false), 'ios_review_login')).toEqual({
      key: 'ios_review_login',
      status: 'PASS',
      detail: 'App Review does not need to sign in.',
    });
    const missing = byKey(iosListingItems(listing({ demo_account_name: '', demo_account_password: '' }), false), 'ios_review_login');
    expect(missing).toMatchObject({ status: 'BLOCK', detail: 'Still empty: demo user name, demo password.' });
  });
});

describe('the Google Play items', () => {
  it('passes a complete listing and reports the listing language', () => {
    const items = androidListingItems(listing());
    expect(items.map((item) => item.key)).toEqual([
      'android_language', 'android_text', 'android_icon', 'android_feature_graphic', 'android_screens', 'android_privacy',
    ]);
    expect(items.every((item) => item.status === 'PASS')).toBe(true);
    expect(items[0].detail).toBe('en-US');
    expect(androidListingItems(listing({ locale: '' }))[0].detail).toBe('en-US');
  });

  it('blocks on each missing piece with its own fix', () => {
    const items = androidListingItems(
      listing({
        name: '',
        short_description: '',
        description: '',
        contact_email: '',
        android_icon: '',
        android_feature_graphic: '',
        android_phone_screenshots: ['https://img.test/a.png'],
        privacy_policy_url: '',
      })
    );
    expect(byKey(items, 'android_text')?.detail).toBe('Still empty: name, short description, description, contact email.');
    expect(byKey(items, 'android_icon')?.detail).toBe('Still empty: app icon (512×512).');
    expect(byKey(items, 'android_feature_graphic')?.detail).toBe('Still empty: feature graphic (1024×500).');
    expect(byKey(items, 'android_screens')?.detail).toBe('Still empty: at least 2 phone screenshots.');
    expect(byKey(items, 'android_privacy')).toMatchObject({ status: 'BLOCK' });
    expect(items.filter((item) => item.status === 'BLOCK')).toHaveLength(5);
    expect(byKey(androidListingItems(listing({ android_phone_screenshots: undefined })), 'android_screens')?.status).toBe('BLOCK');
  });
});
