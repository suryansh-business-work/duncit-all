import { benefitText, podsText } from '../../commissionOffer.copy';
import { assertEditable, assertStatusMove, cleanOffer, OFFER_LIMITS, type CommissionOfferInput } from '../../commissionOffer.validator';

const NOW = new Date('2026-11-30T00:00:00Z');
const input = (over: Partial<CommissionOfferInput> = {}): CommissionOfferInput => ({
  name: '  Diwali zero commission ',
  description: ' Thank you ',
  discount_pct: 100,
  components: ['HOST_COMMISSION', 'PLATFORM_FEE'],
  pods_per_member: 5,
  starts_at: '2026-12-01T00:00:00Z',
  ends_at: '2026-12-31T00:00:00Z',
  ...over,
});

/** The error's field, so a form can put the message beside it. */
const fieldOf = (run: () => unknown): string | undefined => {
  try {
    run();
  } catch (error) {
    const { code, field } = (error as { extensions: { code: string; field?: string } }).extensions;
    expect(code).toBe('BAD_USER_INPUT');
    return field;
  }
  throw new Error('expected a refusal');
};

describe('cleanOffer', () => {
  it('trims the text, puts the charges in order and messages both channels by default', () => {
    expect(cleanOffer(input(), NOW)).toEqual({
      name: 'Diwali zero commission',
      description: 'Thank you',
      discount_pct: 100,
      components: ['PLATFORM_FEE', 'HOST_COMMISSION'],
      pods_per_member: 5,
      starts_at: new Date('2026-12-01T00:00:00Z'),
      ends_at: new Date('2026-12-31T00:00:00Z'),
      notify_email: true,
      notify_whatsapp: true,
    });
  });

  it('takes a missing description as none, and a missing name as no name', () => {
    expect(cleanOffer(input({ description: null }), NOW).description).toBe('');
    expect(fieldOf(() => cleanOffer(input({ name: undefined }), NOW))).toBe('name');
    expect(fieldOf(() => cleanOffer(input({ name: null }), NOW))).toBe('name');
  });

  it('keeps a channel switched off', () => {
    expect(cleanOffer(input({ notify_email: false, notify_whatsapp: false }), NOW)).toMatchObject({
      notify_email: false,
      notify_whatsapp: false,
    });
  });

  it.each([
    ['name', { name: 'ab' }],
    ['name', { name: 'x'.repeat(OFFER_LIMITS.nameMax + 1) }],
    ['description', { description: 'x'.repeat(OFFER_LIMITS.descriptionMax + 1) }],
    ['discount_pct', { discount_pct: 0 }],
    ['discount_pct', { discount_pct: 101 }],
    ['discount_pct', { discount_pct: 12.5 }],
    ['discount_pct', { discount_pct: null }],
    ['components', { components: [] }],
    ['components', { components: null }],
    ['components', { components: ['PLATFORM_FEE', 'GST'] }],
    ['pods_per_member', { pods_per_member: 0 }],
    ['pods_per_member', { pods_per_member: OFFER_LIMITS.podsMax + 1 }],
    ['starts_at', { starts_at: 'soon' }],
    ['ends_at', { ends_at: null }],
    ['ends_at', { ends_at: '2026-12-01T00:00:00Z' }],
    ['ends_at', { starts_at: '2026-10-01T00:00:00Z', ends_at: '2026-11-01T00:00:00Z' }],
    ['ends_at', { ends_at: '2028-12-31T00:00:00Z' }],
  ])('refuses a bad %s and names the field (%j)', (field, over) => {
    expect(fieldOf(() => cleanOffer(input(over as Partial<CommissionOfferInput>), NOW))).toBe(field);
  });
});

describe('what may still change', () => {
  const stored = { ...cleanOffer(input(), NOW), status: 'ACTIVE' as const };

  it('lets a draft change freely', () => {
    expect(() => assertEditable({ ...stored, status: 'DRAFT' }, cleanOffer(input({ discount_pct: 10, pods_per_member: 1 }), NOW))).not.toThrow();
  });

  it('lets a published one change its name, text, end and more pods', () => {
    const next = cleanOffer(input({ name: 'New name', ends_at: '2027-01-10T00:00:00Z', pods_per_member: 8 }), NOW);
    expect(() => assertEditable(stored, next)).not.toThrow();
  });

  it.each([
    ['discount_pct', { discount_pct: 50 }],
    ['components', { components: ['PLATFORM_FEE'] }],
    ['starts_at', { starts_at: '2026-12-02T00:00:00Z' }],
    ['pods_per_member', { pods_per_member: 4 }],
  ])('keeps the promise made on %s', (field, over) => {
    expect(fieldOf(() => assertEditable(stored, cleanOffer(input(over), NOW)))).toBe(field);
  });

  it('refuses any edit of an ended one', () => {
    expect(() => assertEditable({ ...stored, status: 'ENDED' }, cleanOffer(input(), NOW))).toThrow('has ended');
  });
});

describe('status moves', () => {
  const end = new Date('2026-12-31T00:00:00Z');

  it('publishes, pauses, resumes and ends', () => {
    expect(() => assertStatusMove('DRAFT', 'ACTIVE', end, NOW)).not.toThrow();
    expect(() => assertStatusMove('ACTIVE', 'PAUSED', end, NOW)).not.toThrow();
    expect(() => assertStatusMove('PAUSED', 'ACTIVE', end, NOW)).not.toThrow();
    expect(() => assertStatusMove('PAUSED', 'ENDED', end, NOW)).not.toThrow();
  });

  it('refuses going back to draft, pausing a draft and reviving an ended one', () => {
    expect(fieldOf(() => assertStatusMove('ACTIVE', 'DRAFT', end, NOW))).toBe('status');
    expect(fieldOf(() => assertStatusMove('DRAFT', 'PAUSED', end, NOW))).toBe('status');
    expect(fieldOf(() => assertStatusMove('ENDED', 'ACTIVE', end, NOW))).toBe('status');
  });

  it('refuses to publish one whose end has passed', () => {
    expect(fieldOf(() => assertStatusMove('DRAFT', 'ACTIVE', new Date('2026-11-01T00:00:00Z'), NOW))).toBe('ends_at');
  });
});

describe('how a message says it', () => {
  it('says what is free, and what is only lower', () => {
    expect(benefitText({ discount_pct: 100, components: ['PLATFORM_FEE', 'HOST_COMMISSION', 'CLUB_ADMIN'] })).toBe(
      'No Duncit platform fee, host commission and club admin cut'
    );
    expect(benefitText({ discount_pct: 40, components: ['VENUE_COMMISSION'] })).toBe("40% off Duncit's venue commission");
  });

  it('counts the pods for each side', () => {
    expect(podsText(1, 'HOST')).toBe('your next pod');
    expect(podsText(5, 'HOST')).toBe('your next 5 pods');
    expect(podsText(1, 'VENUE')).toBe('the next pod at your venue');
  });
});
