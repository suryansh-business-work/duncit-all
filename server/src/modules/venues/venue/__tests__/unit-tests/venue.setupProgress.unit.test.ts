/** How far a venue is set up: which fields count, which are required, and what blocks approval. */
import { Types } from 'mongoose';
import { missingToApprove, venueSetupProgress, type VenueSetupSource } from '../../venue.setupProgress';

const full = (): VenueSetupSource =>
  ({
    location_id: new Types.ObjectId(),
    venue_categories: [{ sub_category_name: 'Yoga' }],
    cover_image_url: 'https://img.example.test/a.jpg',
    venue_type: 'Studio',
    capacity: 20,
    amenities: ['WIFI'],
    facilities: ['PARKING'],
    security: ['CCTV'],
    settings: {
      holidays: ['2026-12-25'],
      cancellation: { reschedule_only: false, tiers: [{ hours_before: 24, refund_pct: 50 }] },
      offers: { min_business: [{ model: 'PER_GUEST', amount: 100 }] },
    },
    pricing: { price_rules: [{ name: 'Weekend' }] },
    bank_account: { payout_method: 'UPI', upi_id: 'a@upi' },
  }) as unknown as VenueSetupSource;

const missingOf = (venue: VenueSetupSource, key: string) =>
  venueSetupProgress(venue).sections.find((section) => section.key === key)?.missing;

describe('venueSetupProgress', () => {
  it('is 100% and ready when everything is filled', () => {
    const progress = venueSetupProgress(full());
    expect(progress).toMatchObject({ percent: 100, ready: true });
    expect(progress.sections.map((section) => section.key)).toEqual([
      'DETAILS',
      'TYPE_CAPACITY',
      'AMENITIES',
      'LEAVES',
      'FEES',
      'PRICE_RULES',
      'CANCELLATION',
      'PAYOUT',
    ]);
    expect(progress.sections.every((section) => section.done === section.total && section.missing.length === 0)).toBe(true);
  });

  it('is 0% for an empty venue and lists every field as missing', () => {
    const progress = venueSetupProgress({});
    expect(progress).toMatchObject({ percent: 0, ready: false });
    expect(progress.sections[0]).toEqual({
      key: 'DETAILS',
      required: true,
      done: 0,
      total: 3,
      missing: ['CITY', 'CATEGORY', 'COVER_PHOTO'],
    });
    expect(progress.sections.filter((section) => !section.required).map((section) => section.key)).toEqual([
      'AMENITIES',
      'LEAVES',
      'PRICE_RULES',
    ]);
  });

  it('is ready without the optional fields, though not at 100%', () => {
    const venue = { ...full(), cover_image_url: '', amenities: [], facilities: [], security: [] };
    expect(venueSetupProgress(venue)).toMatchObject({ percent: 69, ready: true });
  });

  it('is not ready while one required field is missing', () => {
    expect(venueSetupProgress({ ...full(), capacity: 0 }).ready).toBe(false);
    expect(missingOf({ ...full(), capacity: 0 }, 'TYPE_CAPACITY')).toEqual(['CAPACITY']);
  });

  it('counts "reschedule only" as a cancellation rule, and no rule at all as missing', () => {
    const withRule = (cancellation: unknown) =>
      ({ ...full(), settings: { cancellation } }) as unknown as VenueSetupSource;
    expect(missingOf(withRule({ reschedule_only: true, tiers: [] }), 'CANCELLATION')).toEqual([]);
    expect(missingOf(withRule({ reschedule_only: false, tiers: [] }), 'CANCELLATION')).toEqual(['CANCELLATION']);
  });

  it.each([
    ['a UPI ID', { payout_method: 'UPI', upi_id: 'a@upi' }, true],
    ['UPI with no ID', { payout_method: 'UPI', upi_id: '' }, false],
    ['a bank account with its IFSC', { payout_method: 'NEFT', account_number: '123456789', ifsc_code: 'SBIN0000123' }, true],
    ['a bank account with no IFSC', { payout_method: 'NEFT', account_number: '123456789' }, false],
    ['a method with no account number', { payout_method: 'NEFT', ifsc_code: 'SBIN0000123' }, false],
    ['nothing', null, false],
  ])('payout account: %s', (_name, bank_account, done) => {
    const venue = { ...full(), bank_account } as unknown as VenueSetupSource;
    expect(missingOf(venue, 'PAYOUT')).toEqual(done ? [] : ['PAYOUT_ACCOUNT']);
  });
});

describe('missingToApprove', () => {
  it('names only the fields approval needs, in form order', () => {
    expect(missingToApprove({})).toEqual(['CITY', 'CATEGORY', 'VENUE_TYPE', 'CAPACITY']);
  });

  it('lets a venue through without a price, cancellation rule or bank account', () => {
    expect(missingToApprove({ ...full(), settings: undefined, bank_account: undefined })).toEqual([]);
  });
});
