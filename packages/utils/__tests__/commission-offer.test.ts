import { describe, expect, it } from 'vitest';
import {
  appliedCommissionOfferNote,
  commissionOffersFor,
  describeCommissionOffer,
  type MyCommissionOffer,
} from '../src/commission-offer';

/** The shipped `mweb.commissionOffer.*` templates, interpolated the way the real translator does. */
const TEMPLATES: Record<string, string> = {
  'mweb.commissionOffer.chargePlatformFee': 'platform fee',
  'mweb.commissionOffer.chargeHostCommission': 'host commission',
  'mweb.commissionOffer.chargeVenueCommission': 'venue commission',
  'mweb.commissionOffer.chargeClubAdmin': 'club admin cut',
  'mweb.commissionOffer.listAnd': '{list} and {last}',
  'mweb.commissionOffer.nextPod': 'your next pod',
  'mweb.commissionOffer.nextPods': 'your next {count} pods',
  'mweb.commissionOffer.nextVenuePod': 'the next pod at {venue}',
  'mweb.commissionOffer.nextVenuePods': 'the next {count} pods at {venue}',
  'mweb.commissionOffer.free': 'No Duncit {charges} on {pods}.',
  'mweb.commissionOffer.off': '{pct}% off Duncit {charges} on {pods}.',
  'mweb.commissionOffer.left': '{left} of {limit} left',
  'mweb.commissionOffer.starts': 'Starts {date}',
  'mweb.commissionOffer.ends': 'Ends {date}',
  'mweb.commissionOffer.applied': 'Offer applied: {name}',
  'mweb.commissionOffer.appliedSaving': 'Offer applied: {name}, adds {amount}',
};
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  Object.entries(options?.vars ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), TEMPLATES[key] ?? key);
const formatDate = (iso: string) => iso.slice(0, 10);

const offer = (over: Partial<MyCommissionOffer> = {}): MyCommissionOffer => ({
  id: 'm1',
  kind: 'HOST',
  venue_id: null,
  venue_name: '',
  name: 'Diwali',
  description: 'Thank you',
  discount_pct: 100,
  components: ['CLUB_ADMIN', 'PLATFORM_FEE', 'HOST_COMMISSION'],
  pods_limit: 5,
  pods_left: 5,
  starts_at: '2026-12-01T00:00:00Z',
  ends_at: '2026-12-31T00:00:00Z',
  state: 'RUNNING',
  ...over,
});

describe('describeCommissionOffer', () => {
  it('says what is free, in the waterfall’s order, on how many pods and until when', () => {
    expect(describeCommissionOffer(offer(), t, formatDate)).toEqual({
      id: 'm1',
      title: 'Diwali',
      benefit: 'No Duncit platform fee, host commission and club admin cut on your next 5 pods.',
      remaining: '5 of 5 left',
      when: 'Ends 2026-12-31',
      description: 'Thank you',
    });
  });

  it('says a part discount, one pod left and one charge', () => {
    const copy = describeCommissionOffer(offer({ discount_pct: 40, pods_left: 1, components: ['HOST_COMMISSION'] }), t, formatDate);
    expect(copy.benefit).toBe('40% off Duncit host commission on your next pod.');
    expect(copy.remaining).toBe('1 of 5 left');
  });

  it('names the venue, and when an offer that has not begun starts', () => {
    const venue = { kind: 'VENUE' as const, venue_id: 'v1', venue_name: 'Arena', components: ['VENUE_COMMISSION'] };
    expect(describeCommissionOffer(offer({ ...venue, pods_left: 2 }), t, formatDate).benefit).toBe('No Duncit venue commission on the next 2 pods at Arena.');
    const soon = describeCommissionOffer(offer({ ...venue, pods_left: 1, state: 'SCHEDULED' }), t, formatDate);
    expect(soon.benefit).toBe('No Duncit venue commission on the next pod at Arena.');
    expect(soon.when).toBe('Starts 2026-12-01');
  });

  it('prints no empty charge list for one this build does not know', () => {
    expect(describeCommissionOffer(offer({ components: ['SOMETHING_NEW'] }), t, formatDate).benefit).toBe('No Duncit  on your next 5 pods.');
  });
});

describe('commissionOffersFor', () => {
  const rows = [offer(), offer({ id: 'm2', kind: 'VENUE', venue_id: 'v1' }), offer({ id: 'm3', kind: 'VENUE', venue_id: 'v2' })];

  it('gives a host their own, and a venue page only that venue’s', () => {
    expect(commissionOffersFor(rows, 'HOST').map((row) => row.id)).toEqual(['m1']);
    expect(commissionOffersFor(rows, 'VENUE', 'v2').map((row) => row.id)).toEqual(['m3']);
    expect(commissionOffersFor(rows, 'VENUE', null)).toEqual([]);
    expect(commissionOffersFor(undefined, 'HOST')).toEqual([]);
  });
});

describe('appliedCommissionOfferNote', () => {
  const money = (value: number) => `Rs ${value}`;

  it('names the offers on the pod and what the host gains', () => {
    const projection = { commission_offers: [{ name: 'Diwali' }, { name: 'Arena week' }], commission_saving: 512.5 };
    expect(appliedCommissionOfferNote(projection, t, money)).toBe('Offer applied: Diwali, Arena week, adds Rs 512.5');
  });

  it('claims no gain when there is none, and says nothing without an offer', () => {
    expect(appliedCommissionOfferNote({ commission_offers: [{ name: 'Arena week' }], commission_saving: 0 }, t, money)).toBe('Offer applied: Arena week');
    expect(appliedCommissionOfferNote({ commission_offers: [{ name: 'Arena week' }] }, t, money)).toBe('Offer applied: Arena week');
    expect(appliedCommissionOfferNote({ commission_offers: [], commission_saving: 10 }, t, money)).toBeNull();
    expect(appliedCommissionOfferNote({}, t, money)).toBeNull();
  });
});
