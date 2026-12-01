import { SHIPPED_CLIENT_KEYS } from '@modules/platform/localization/shipped-keys';
import { fill } from '@modules/crm/marketing/podPromo/podPromo.copy';

/**
 * A pod's money in the five rows every Duncit screen shows, for an AI client:
 * host, venue, club admin, Duncit Commission & Fees, and Govt Charges (GST).
 * GST is the government's, so it is never inside Duncit's row.
 *
 * Server twin of `buildEarningsSplit` (packages/utils/src/earnings-split.ts):
 * the server imports no `@duncit/*` package, and a unit test holds the two to
 * the same rows, figures and words. Every figure is read off the waterfall the
 * API answered; nothing is calculated here but the grouping. The words are the
 * apps' own (`earnings.split.*`, carried to the server as SHIPPED_CLIENT_KEYS).
 */

/** The waterfall fields the rows are read from: the tools select exactly these. */
export const WATERFALL_FIELDS = [
  'amount',
  'gst_pct',
  'gst_amount',
  'net_amount',
  'platform_fee_pct',
  'platform_fee_amount',
  'pool_amount',
  'club_admin_pct',
  'club_admin_amount',
  'venue_amount',
  'venue_commission_pct',
  'venue_commission_amount',
  'venue_receives',
  'host_amount',
  'host_commission_pct',
  'host_commission_amount',
  'host_receives',
] as const;

export type PodWaterfall = Record<(typeof WATERFALL_FIELDS)[number], number>;

export type MoneyRowKey = 'host' | 'venue' | 'club' | 'duncit' | 'govt';

export interface MoneyLine {
  key: string;
  label: string;
  amount: number;
  amount_text: string;
  /** Hand-checkable arithmetic for the line. */
  formula: string;
}

export interface MoneyRow {
  key: MoneyRowKey;
  title: string;
  amount: number;
  amount_text: string;
  /** Share of the total collection, in percent. */
  share_pct: number;
  /** What the row is, in one sentence (Duncit and govt only). */
  note?: string;
  lines: MoneyLine[];
}

export interface PodMoneySplit {
  collection: number;
  collection_text: string;
  rows: MoneyRow[];
  /** The five rows add back to the collection. */
  reconciled: boolean;
}

/** 'host' = the person reading their own pod; 'staff' = anybody else reading it. */
export type MoneyViewer = 'host' | 'staff';

const TOLERANCE = 0.02;
const round2 = (value: number): number => Math.round(value * 100) / 100;

const copy = (key: string, vars?: Record<string, string | number>): string =>
  fill(SHIPPED_CLIENT_KEYS[`earnings.split.${key}`], vars);

const AMOUNT = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Whether the API ran a calculation at all: a free pod, or one in no state to settle, answers all zeros. */
export const hasWaterfall = (w: PodWaterfall): boolean => WATERFALL_FIELDS.some((field) => w[field] !== 0);

export function podMoneySplit(w: PodWaterfall, symbol: string, viewer: MoneyViewer): PodMoneySplit {
  const money = (value: number): string => `${symbol}${AMOUNT.format(value)}`;
  const line = (key: string, label: string, amount: number, formula: string): MoneyLine => ({
    key,
    label,
    amount,
    amount_text: money(amount),
    formula,
  });
  const row = (key: MoneyRowKey, title: string, amount: number, lines: MoneyLine[], note?: string): MoneyRow => ({
    key,
    title,
    amount: round2(amount),
    amount_text: money(round2(amount)),
    share_pct: w.amount > 0 ? round2((amount / w.amount) * 100) : 0,
    ...(note && { note }),
    lines,
  });
  const percentOf = (base: number, pct: number): string => copy('percentOf', { base: money(base), pct });

  // A venue offer's commission is charged beside what the venue is paid, never
  // out of it; its base is the agreed price, which the waterfall does not carry.
  const venueKeepsWhole = w.venue_commission_amount > 0 && w.venue_receives >= w.venue_amount;
  const venueCommissionFormula = venueKeepsWhole
    ? copy('venueCommissionAgreedFormula')
    : percentOf(w.venue_amount, w.venue_commission_pct);
  const venueLines = venueKeepsWhole
    ? [line('venue-paid', copy('venuePaidLabel'), w.venue_receives, copy('venuePaidFormula'))]
    : [
        line('venue-slot', copy('venueSlotLabel'), w.venue_amount, copy('venueSlotFormula')),
        line(
          'venue-commission',
          copy('lessVenueCommissionLabel', { pct: w.venue_commission_pct }),
          w.venue_commission_amount,
          venueCommissionFormula
        ),
      ];

  const duncitTotal = w.platform_fee_amount + w.host_commission_amount + w.venue_commission_amount;
  const isHost = viewer === 'host';
  const rows = [
    row('host', copy(isHost ? 'yourEarningTitle' : 'hostTitle'), w.host_receives, [
      line(
        'host-net',
        copy(isHost ? 'hostNetLabel' : 'hostReceivesLabel'),
        w.host_receives,
        copy('hostNetSplitFormula', {
          amount: money(w.amount),
          venue: money(w.venue_receives),
          club: money(w.club_admin_amount),
          duncit: money(round2(duncitTotal)),
          gst: money(w.gst_amount),
        })
      ),
    ]),
    row('venue', copy('venueTitle'), w.venue_receives, venueLines),
    row('club', copy('clubTitle'), w.club_admin_amount, [
      line(
        'club-admin',
        copy('clubAdminLabel', { pct: w.club_admin_pct }),
        w.club_admin_amount,
        copy('clubAdminFormula', { pool: money(w.pool_amount), pct: w.club_admin_pct })
      ),
    ]),
    row(
      'duncit',
      copy('duncitFeesTitle'),
      duncitTotal,
      [
        line(
          'host-commission',
          copy('hostCommissionLabel', { pct: w.host_commission_pct }),
          w.host_commission_amount,
          percentOf(Math.max(w.host_amount, 0), w.host_commission_pct)
        ),
        line(
          'venue-commission',
          copy('venueCommissionLabel', { pct: w.venue_commission_pct }),
          w.venue_commission_amount,
          venueCommissionFormula
        ),
        line(
          'platform-fee',
          copy('platformFeeLabel', { pct: w.platform_fee_pct }),
          w.platform_fee_amount,
          percentOf(w.net_amount, w.platform_fee_pct)
        ),
      ],
      copy('duncitNote')
    ),
    row(
      'govt',
      copy('govtTitle'),
      w.gst_amount,
      [
        line(
          'gst',
          copy('gstLabel', { pct: w.gst_pct }),
          w.gst_amount,
          copy('gstFormula', { amount: money(w.amount), pct: w.gst_pct, divisor: 100 + w.gst_pct })
        ),
      ],
      copy('govtNote')
    ),
  ];

  const total = round2(rows.reduce((sum, each) => sum + each.amount, 0));
  return {
    collection: w.amount,
    collection_text: money(w.amount),
    rows,
    reconciled: Math.abs(total - w.amount) <= TOLERANCE,
  };
}
