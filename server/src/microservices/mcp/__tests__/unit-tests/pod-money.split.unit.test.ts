import { SHIPPED_CLIENT_KEYS } from '@modules/platform/localization/shipped-keys';
import { fill } from '@modules/crm/marketing/podPromo/podPromo.copy';
import { hasWaterfall, podMoneySplit, WATERFALL_FIELDS, type MoneyViewer, type PodWaterfall } from '../../tools/pods/pod-money.split';
import { buildEarningsSplit } from '../../../../../../packages/utils/src/earnings-split';

/**
 * The MCP rows are a server twin of the builder every screen uses, so they are
 * compared with it here: the same rows, figures and words, or this fails.
 */

const ZERO = Object.fromEntries(WATERFALL_FIELDS.map((field) => [field, 0])) as PodWaterfall;

// ₹1,000 × 29 spots with a ₹300 slot, 10% of it Duncit's.
const SLOT: PodWaterfall = {
  ...ZERO,
  amount: 29000,
  gst_pct: 18,
  gst_amount: 4423.73,
  net_amount: 24576.27,
  platform_fee_pct: 5,
  platform_fee_amount: 1228.81,
  pool_amount: 23347.46,
  venue_amount: 300,
  venue_commission_pct: 10,
  venue_commission_amount: 30,
  venue_receives: 270,
  host_amount: 23047.46,
  host_commission_pct: 10,
  host_commission_amount: 2304.75,
  host_receives: 20742.71,
};
// A venue offer: the venue is paid ₹900 whole and the ₹100 commission is charged beside it.
const OFFER: PodWaterfall = {
  ...SLOT,
  venue_amount: 900,
  venue_commission_amount: 100,
  venue_receives: 900,
  host_amount: 22347.46,
  host_commission_amount: 2234.75,
  host_receives: 20112.71,
};
const CLUB: PodWaterfall = {
  ...SLOT,
  club_admin_pct: 3,
  club_admin_amount: 700.42,
  host_amount: 22347.04,
  host_commission_amount: 2234.7,
  host_receives: 20112.34,
};
const NO_VENUE: PodWaterfall = {
  ...SLOT,
  venue_amount: 0,
  venue_commission_amount: 0,
  venue_receives: 0,
  host_amount: 23347.46,
  host_commission_amount: 2334.75,
  host_receives: 21012.71,
};
// One booking against a ₹2,000 slot: the host side is below zero.
const LOSS: PodWaterfall = {
  ...SLOT,
  amount: 1000,
  gst_amount: 152.54,
  net_amount: 847.46,
  platform_fee_amount: 42.37,
  pool_amount: 805.09,
  venue_amount: 2000,
  venue_commission_amount: 200,
  venue_receives: 1800,
  host_amount: -1194.91,
  host_commission_amount: 0,
  host_receives: -1194.91,
};

const CASES: Array<[string, PodWaterfall]> = [
  ['a booked slot', SLOT],
  ['a venue offer', OFFER],
  ['a club admin cut', CLUB],
  ['no venue', NO_VENUE],
  ['a host loss', LOSS],
  ['nothing collected', ZERO],
];

const t = (key: string, options?: { vars?: Record<string, string | number> }) => fill(SHIPPED_CLIENT_KEYS[key], options?.vars);

describe('podMoneySplit against the builder the screens use', () => {
  const viewers: MoneyViewer[] = ['host', 'staff'];
  it.each(CASES.flatMap(([name, w]) => viewers.map((viewer) => [name, viewer, w] as const)))('has the same rows for %s, read by %s', (_name, viewer, w) => {
    const ours = podMoneySplit(w, '₹', viewer);
    const theirs = buildEarningsSplit({ ...w, duncit_revenue: 0, host_earn_pct: 0 } as Parameters<typeof buildEarningsSplit>[0], { symbol: '₹', t, viewer });
    const rows = ours.rows.map(({ amount_text: _text, lines, ...row }) => ({ ...row, lines: lines.map(({ amount_text: _line, ...line }) => line) }));
    expect(rows).toEqual(theirs.buckets);
    expect(ours.collection).toBe(theirs.collection);
    expect(ours.reconciled).toBe(theirs.reconciled);
  });
});

describe('podMoneySplit', () => {
  const row = (w: PodWaterfall, key: string) => podMoneySplit(w, '₹', 'staff').rows.find((each) => each.key === key);

  it('lists host, venue, club admin, Duncit and govt, in that order', () => {
    expect(podMoneySplit(SLOT, '₹', 'staff').rows.map((each) => [each.key, each.title, each.amount])).toEqual([
      ['host', 'Host Earning', 20742.71],
      ['venue', 'Venue Take', 270],
      ['club', 'Club Admin Take', 0],
      ['duncit', 'Duncit Commission & Fees', 3563.56],
      ['govt', 'Govt Charges (GST)', 4423.73],
    ]);
  });

  it('keeps GST out of Duncit’s row and alone in its own', () => {
    expect(row(SLOT, 'duncit')?.lines.map((line) => line.key)).toEqual(['host-commission', 'venue-commission', 'platform-fee']);
    expect(row(SLOT, 'govt')?.lines).toEqual([
      { key: 'gst', label: 'GST @18% (paid to Govt.)', amount: 4423.73, amount_text: '₹4,423.73', formula: '₹29,000.00 (total collection) × 18 ÷ 118' },
    ]);
  });

  it('says in one sentence what Duncit’s and the govt row are, and nothing on the others', () => {
    expect(row(SLOT, 'duncit')?.note).toBe('What Duncit charges to run the platform. No GST is counted here.');
    expect(row(SLOT, 'govt')?.note).toBe('Tax already inside the ticket price. It goes to the government, not to Duncit.');
    for (const key of ['host', 'venue', 'club']) expect(row(SLOT, key)).not.toHaveProperty('note');
  });

  it('names the host’s row for whoever is reading', () => {
    expect(podMoneySplit(SLOT, '₹', 'host').rows[0].title).toBe('Your Earning (Host)');
    expect(podMoneySplit(SLOT, '₹', 'staff').rows[0].title).toBe('Host Earning');
  });

  it('gives every amount as Indian-grouped text in the pod’s own currency', () => {
    expect(podMoneySplit({ ...SLOT, amount: 1234567.5 }, '₹', 'staff').collection_text).toBe('₹12,34,567.50');
    expect(podMoneySplit(SLOT, '$', 'staff').rows[4].amount_text).toBe('$4,423.73');
  });

  it('shows a venue offer’s whole payment, with no “Less” line and no made-up arithmetic', () => {
    expect(row(OFFER, 'venue')?.lines.map((line) => [line.key, line.amount])).toEqual([['venue-paid', 900]]);
    expect(row(OFFER, 'duncit')?.lines.find((line) => line.key === 'venue-commission')).toMatchObject({
      amount: 100,
      formula: 'Taken on the price agreed with the venue',
    });
  });

  it('adds the five rows back to the collection, or says they do not', () => {
    for (const w of [SLOT, OFFER, CLUB, NO_VENUE]) expect(podMoneySplit(w, '₹', 'staff').reconciled).toBe(true);
    expect(podMoneySplit({ ...SLOT, club_admin_amount: 700.42 }, '₹', 'staff').reconciled).toBe(false);
  });

  it('shares nothing out of nothing', () => {
    expect(podMoneySplit(ZERO, '₹', 'staff').rows.every((each) => each.share_pct === 0 && each.amount === 0)).toBe(true);
  });

  it('ships every word it prints', () => {
    const text = JSON.stringify([podMoneySplit(SLOT, '₹', 'host'), podMoneySplit(OFFER, '₹', 'staff')]);
    expect(text).not.toMatch(/\{\w+\}|undefined/);
  });
});

describe('hasWaterfall', () => {
  it('is false only when the API ran no calculation', () => {
    expect(hasWaterfall(ZERO)).toBe(false);
    expect(hasWaterfall(SLOT)).toBe(true);
    expect(hasWaterfall({ ...ZERO, host_receives: -2000 })).toBe(true);
  });
});
