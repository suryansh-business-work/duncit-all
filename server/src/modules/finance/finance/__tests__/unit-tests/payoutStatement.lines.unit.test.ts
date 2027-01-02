import { releasePayout } from '../../payoutStatement';
import { payoutStatementLines } from '../../payoutStatement.lines';
import { toPaise } from '@utils/money';

/** A statement's lines are recorded figures only, and always add up to the net paid. */
type Release = Parameters<typeof payoutStatementLines>[0];
type Breakdown = Parameters<typeof payoutStatementLines>[1];

const release = (over: Record<string, unknown> = {}): Release =>
  ({ kind: 'HOST_PAYMENT', amount_requested: 180, approved_amount: 180, tax: null, ...over }) as unknown as Release;

/** ₹1180 of tickets: ₹180 GST, ₹50 fee, ₹95 club admin, ₹655 venue, ₹200 host share less ₹20 commission. */
const v2 = {
  version: 2,
  gst_pct: 18,
  gst_amount: 180,
  net_amount: 1000,
  platform_fee_pct: 5,
  platform_fee_amount: 50,
  pool_amount: 950,
  club_admin_pct: 10,
  club_admin_amount: 95,
  share_amount: 200,
  commission_pct: 10,
  commission_amount: 20,
} as unknown as Breakdown;

const net = (lines: ReturnType<typeof payoutStatementLines>) =>
  lines.filter((l) => l.sign !== '=').reduce((sum, l) => sum + (l.sign === '-' ? -1 : 1) * toPaise(l.value), 0) / 100;

const read = (lines: ReturnType<typeof payoutStatementLines>) => lines.map((l) => `${l.sign} ${l.label} ${l.value}`);

describe('payoutStatementLines', () => {
  it('walks a host from the ticket money to the payout, naming the platform fee and club admin cut', () => {
    const lines = payoutStatementLines(release(), v2, true);
    expect(read(lines)).toEqual([
      '+ Ticket money settled 1180',
      '- GST (18%) 180',
      '- Platform fee (5%) 50',
      '- Club admin cut (10%) 95',
      '- Venue share 655',
      '- Duncit commission (10%) 20',
      '= Your Payout 180',
    ]);
    expect(net(lines)).toBe(180);
  });

  it('shows a part approval and the tax withheld as their own lines', () => {
    const doc = release({ approved_amount: 150, tax: { tds_amount: 0.15, tcs_amount: 0.75, total_amount: 0.9 } });
    const lines = payoutStatementLines(doc, v2, true);
    expect(read(lines).slice(-4)).toEqual([
      '- Not approved by Finance 30',
      '- TDS (income tax) 0.15',
      '- TCS (GST) 0.75',
      '= Your Payout 149.1',
    ]);
    expect(net(lines)).toBe(149.1);
    expect(releasePayout(doc)).toBe(149.1);
  });

  it('prints what the recorded figures do not explain as an adjustment, either way', () => {
    const up = payoutStatementLines(release({ amount_requested: 200, approved_amount: 200 }), v2, true);
    expect(read(up)).toContain('+ Adjustment 20');
    expect(net(up)).toBe(200);
    const down = payoutStatementLines(release({ amount_requested: 170, approved_amount: null }), v2, true);
    expect(read(down)).toContain('- Adjustment 10');
    expect(net(down)).toBe(170);
  });

  it('gives a venue its price, less commission only when the venue paid it', () => {
    const venue = { kind: 'VENUE_BILLING', amount_requested: 180, approved_amount: 180 };
    expect(read(payoutStatementLines(release(venue), v2, true))).toEqual([
      '+ Venue bill 200',
      '- Duncit commission (10%) 20',
      '= Your Payout 180',
    ]);
    const onTop = release({ ...venue, amount_requested: 200, approved_amount: 200 });
    expect(read(payoutStatementLines(onTop, v2, true))).toEqual(['+ Venue bill 200', '= Your Payout 200']);
  });

  it('names no GST without a GSTIN, but keeps tax an older settlement took', () => {
    const labels = payoutStatementLines(release(), v2, false).map((l) => l.label);
    expect(labels).toContain('Other deductions');
    expect(labels.some((label) => label.startsWith('GST'))).toBe(false);
  });

  it('keeps an older settlement’s own lines and still adds up', () => {
    const v1 = {
      version: 1,
      collected_total: 5000,
      venue_bill: 1500,
      gst_pct: 18,
      gst_amount: 630,
      duncit_pct: 70,
      duncit_amount: 2009,
    } as unknown as Breakdown;
    const host = payoutStatementLines(release({ amount_requested: 861, approved_amount: 861 }), v1, true);
    expect(read(host)).toEqual([
      '+ Total collected 5000',
      '- Venue bill 1500',
      '- GST (18%) 630',
      '- Duncit Taken (70%) 2009',
      '= Your Payout 861',
    ]);
    const venue = payoutStatementLines(release({ kind: 'VENUE_BILLING', amount_requested: 900, approved_amount: 900 }), v1, true);
    expect(net(venue)).toBe(900);
    expect(read(venue)[0]).toBe('+ Venue bill 1500');
  });

  it('shows GST charged on top of the commission, and still adds up to what was paid', () => {
    const doc = release({
      kind: 'ECOMM_PAYMENT',
      amount_requested: 1062,
      approved_amount: 1062,
      commission_invoice: { gst_on_top_amount: 21.24 },
    });
    const lines = payoutStatementLines(doc, v2, true);
    expect(read(lines).slice(-2)).toEqual(['- GST on Duncit commission 21.24', '= Your Payout 1040.76']);
    expect(net(lines)).toBe(1040.76);
    expect(releasePayout(doc)).toBe(1040.76);
  });
});
