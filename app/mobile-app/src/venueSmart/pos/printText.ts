import {
  FoodTaxMode,
  VenuePosPaymentStatus,
  type VsPosBillFragment,
  type VsPosReprintKotMutation,
} from '@/generated/graphql/graphql';

import { billTitle, typeLabel } from './billText';
import { lineDetail } from './lineDetail';
import { money } from './money';
import type { PosBillView } from './useBill';

/**
 * Kitchen tickets and receipts as plain text, for the phone's share sheet
 * (a print app, WhatsApp to the kitchen). Every amount is the server's, set
 * out with the same `money` the receipt screen uses.
 */

type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;
type Kot = VsPosReprintKotMutation['reprintVenuePosKot'];
type BillLine = VsPosBillFragment['lines'][number];

/** One kitchen ticket of a bill and the lines it carried. */
export interface BillTicket {
  kotId: string;
  lines: BillLine[];
}

/** The bill's kitchen tickets, in the order they were sent, with their lines still on the bill. */
export function billTickets(bill: Pick<VsPosBillFragment, 'lines'>): BillTicket[] {
  const tickets = new Map<string, BillLine[]>();
  for (const line of bill.lines) {
    if (!line.sent || line.voided || !line.kot_id) continue;
    tickets.set(line.kot_id, [...(tickets.get(line.kot_id) ?? []), line]);
  }
  return [...tickets].map(([kotId, lines]) => ({ kotId, lines }));
}

const lineText = (
  t: Translate,
  line: {
    qty: number;
    name: string;
    size: string | null;
    modifiers: readonly string[];
    note: string | null;
  },
) => {
  const detail = lineDetail(line);
  const head = t('venueSmartPos.bill.line', { vars: { qty: line.qty, name: line.name } });
  return detail ? `${head}\n   ${detail}` : head;
};

/** A kitchen ticket: its number and station, the bill and its note, then each item with its choices. */
export function kotText(t: Translate, kot: Kot): string {
  return [
    t('venueSmartPos.kot.heading', {
      vars: { no: kot.kot_no, station: t(`venueSmartPos.kot.station.${kot.station}`) },
    }),
    `${billTitle(t, kot)} · ${typeLabel(t, kot.order_type)}`,
    ...(kot.note ? [t('venueSmartOrders.card.note', { vars: { note: kot.note } })] : []),
    '',
    ...kot.lines.map((line) => lineText(t, line)),
  ].join('\n');
}

/** A slip to check the printer with: the till, its paper width and one plain line. */
export function testReceiptText(t: Translate, till: string, width: string): string {
  const name = till.trim();
  return [
    t('venueSmartPos.testReceipt.title'),
    ...(name ? [name] : []),
    t('venueSmartPos.testReceipt.width', { vars: { mm: width } }),
    '',
    t('venueSmartPos.testReceipt.body'),
  ].join('\n');
}

const row = (label: string, value: string) => `${label}: ${value}`;

/** A paid bill's receipt: the venue, the bill, its items, its money and how it was paid. */
export function receiptText(t: Translate, bill: PosBillView): string {
  const symbol = bill.receipt?.currency_symbol;
  const amount = (paise: number) => money(paise, symbol);
  const venue = bill.receipt
    ? [bill.receipt.venue_name, bill.receipt.venue_area, bill.receipt.register_name]
    : [];
  const items = bill.lines
    .filter((line) => !line.voided)
    .map((line) =>
      row(
        lineText(t, { ...line, modifiers: line.modifiers.map((pick) => pick.name) }),
        amount(line.line_paise),
      ),
    );
  const coupon = bill.discount?.coupon_code;
  const discountLabel = coupon
    ? t('venueSmartPos.receipt.coupon', { vars: { code: coupon } })
    : t('venueSmartPos.bill.discount');
  const taxLabel =
    bill.tax_mode === FoodTaxMode.Inclusive
      ? t('venueSmartPos.bill.taxIncluded')
      : t('venueSmartPos.bill.tax');
  const totals = [
    row(t('venueSmartPos.bill.subtotal'), amount(bill.subtotal_paise)),
    bill.discount_paise > 0 ? row(discountLabel, `−${amount(bill.discount_paise)}`) : null,
    bill.tax_paise > 0 ? row(taxLabel, amount(bill.tax_paise)) : null,
    row(t('venueSmartPos.bill.total'), amount(bill.total_paise)),
  ];
  const paid = bill.payments
    .filter((payment) => payment.status === VenuePosPaymentStatus.Confirmed)
    .flatMap((payment) => [
      row(t(`venueSmartPos.method.${payment.method}`), amount(payment.amount_paise)),
      payment.change_paise
        ? t('venueSmartPos.receipt.change', { vars: { change: amount(payment.change_paise) } })
        : null,
    ]);
  const refunded =
    bill.refunded_paise > 0
      ? row(t('venueSmartPos.bill.refunded'), amount(bill.refunded_paise))
      : null;
  return [...venue, billTitle(t, bill), '', ...items, '', ...totals, ...paid, refunded]
    .filter((part): part is string => part !== null)
    .join('\n');
}
