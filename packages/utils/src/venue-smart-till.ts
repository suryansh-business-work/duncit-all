/**
 * Venue Smart's till around the bill: finding a dish by its scanned barcode,
 * what is ready before a till opens, the lines a shift's summary prints, and
 * the counter's activity log in words. Shared by the Venue Studio app and the
 * web counter (Partners portal, mWeb). Framework-free; a label is built with
 * the surface's own `t`.
 */

type Translate = (key: string, options?: { vars: Record<string, string | number> }) => string;

/** A UPC-A read by an iPhone arrives as EAN-13 with a leading 0; both spellings are one product. */
const barcodeKey = (code: string): string => {
  const typed = code.trim().toLowerCase();
  return typed.length === 13 && typed.startsWith('0') ? typed.slice(1) : typed;
};

/** The dish a scanned or typed barcode belongs to; null when none has it. */
export function venuePosDishByBarcode<D extends { barcode?: string | null }>(dishes: readonly D[], code: string): D | null {
  const wanted = barcodeKey(code);
  return (wanted && dishes.find((dish) => barcodeKey(dish.barcode ?? '') === wanted)) || null;
}

/** What a barcode came to: the dish to add, or why none can be. */
export type VenuePosScan<D> = { dish: D; refusal: null } | { dish: null; refusal: string };

/** Looks a scanned or typed barcode up on the menu; an unknown code and a dish that cannot be sold now say so. */
export function venuePosScan<D extends { name: string; barcode?: string | null; sold_out: boolean; available: boolean }>(
  t: Translate,
  dishes: readonly D[],
  code: string,
): VenuePosScan<D> {
  const dish = venuePosDishByBarcode(dishes, code);
  if (!dish) return { dish: null, refusal: t('venueSmartPos.scan.notFound', { vars: { code } }) };
  if (dish.sold_out || !dish.available) return { dish: null, refusal: t('venueSmartPos.scan.soldOut', { vars: { name: dish.name } }) };
  return { dish, refusal: null };
}

export interface VenuePosCheckDevice {
  role: string;
  online: boolean;
}

/** The till's own set-up, as its settings hold it. */
export interface VenuePosCheckSettings {
  receipt_printer: { name: string } | null;
  card_terminal: { label: string; paired: boolean } | null;
}

/** One line of "Before you open": what it is, how it is, and whether it needs a look. */
export interface VenuePosCheck {
  key: 'kitchen' | 'counter' | 'printer' | 'card';
  label: string;
  detail: string;
  ok: boolean;
}

const named = (name: string, state: string) => (name ? `${name} · ${state}` : state);

function deviceCheck(t: Translate, key: 'kitchen' | 'counter', role: string, devices: readonly VenuePosCheckDevice[]): VenuePosCheck[] {
  const all = devices.filter((device) => device.role === role);
  if (all.length === 0) return [];
  const online = all.filter((device) => device.online).length;
  const ok = online === all.length;
  const state = online === 0 ? 'offline' : 'partly';
  return [{ key, ok, label: t(`venueSmartPos.checks.${key}`), detail: t(`venueSmartPos.checks.${ok ? 'online' : state}`, { vars: { online, total: all.length } }) }];
}

/**
 * What a cashier looks at before opening the till: the kitchen and counter
 * devices that are paired, and the printer and card machine this till is set
 * up with. Only what the venue uses is listed, and none of it stops the till
 * from opening. A printer says only that it is set up: nothing can tell the
 * server whether it is switched on.
 */
export function venuePosOpeningChecks(t: Translate, devices: readonly VenuePosCheckDevice[], settings: Readonly<VenuePosCheckSettings>): VenuePosCheck[] {
  const checks = [...deviceCheck(t, 'kitchen', 'KITCHEN', devices), ...deviceCheck(t, 'counter', 'REGISTER', devices)];
  const printer = settings.receipt_printer;
  if (printer) checks.push({ key: 'printer', ok: true, label: t('venueSmartPos.checks.printer'), detail: named(printer.name, t('venueSmartPos.checks.setUp')) });
  const card = settings.card_terminal;
  if (card) {
    const state = t(card.paired ? 'venueSmartPos.checks.connected' : 'venueSmartPos.checks.notConnected');
    checks.push({ key: 'card', ok: card.paired, label: t('venueSmartPos.checks.card'), detail: named(card.label, state) });
  }
  return checks;
}

/** A shift's figures, as VenueShift answers them. */
export interface VenuePosShiftFigures {
  register_name: string;
  cashier_name: string;
  opened_at: string;
  closed_at: string | null;
  order_count: number;
  opening_cash_paise: number;
  expected_cash_paise: number | null;
  counted_cash_paise: number | null;
  difference_paise: number | null;
  totals: { upi_paise: number; cash_paise: number; card_paise: number; total_paise: number; cash_refunds_paise: number } | null;
}

export interface VenuePosRow {
  key: string;
  label: string;
  value: string;
}

/** How the surface writes money and times. */
export interface VenuePosFormat {
  money: (paise: number) => string;
  when: (iso: string) => string;
}

/** Counted cash against what the drawer should hold, in words: matches, short by, or extra. */
export function venuePosDifferenceText(t: Translate, difference: number, money: VenuePosFormat['money']): string {
  if (difference === 0) return t('venueSmartPos.close.matches');
  return t(difference < 0 ? 'venueSmartPos.close.short' : 'venueSmartPos.close.extra', { vars: { amount: money(Math.abs(difference)) } });
}

/** A shift's summary line by line, to show, share or print. A figure the shift does not have yet is left out. */
export function venuePosShiftRows(t: Translate, shift: Readonly<VenuePosShiftFigures>, format: VenuePosFormat): VenuePosRow[] {
  const { money, when } = format;
  const { totals } = shift;
  const row = (key: string, labelKey: string, value: string): VenuePosRow => ({ key, label: t(labelKey), value });
  const figure = (key: string, labelKey: string, paise: number | null) => (paise === null ? [] : [row(key, labelKey, money(paise))]);
  return [
    row('register', 'venueSmartPos.summary.register', shift.register_name),
    ...(shift.cashier_name ? [row('cashier', 'venueSmartPos.role.CASHIER', shift.cashier_name)] : []),
    row('opened', 'venueSmartPos.summary.opened', when(shift.opened_at)),
    ...(shift.closed_at ? [row('closed', 'venueSmartPos.summary.closed', when(shift.closed_at))] : []),
    row('bills', 'venueSmartPos.summary.bills', String(shift.order_count)),
    ...(totals
      ? [
          row('total', 'venueSmartPos.summary.total', money(totals.total_paise)),
          row('upi', 'venueSmartPos.method.UPI', money(totals.upi_paise)),
          row('cash', 'venueSmartPos.method.CASH', money(totals.cash_paise)),
          row('card', 'venueSmartPos.method.CARD', money(totals.card_paise)),
        ]
      : []),
    row('opening', 'venueSmartPos.close.opening', money(shift.opening_cash_paise)),
    ...(totals && totals.cash_refunds_paise > 0 ? [row('refunds', 'venueSmartPos.close.cashRefunds', `−${money(totals.cash_refunds_paise)}`)] : []),
    ...figure('expected', 'venueSmartPos.close.expected', shift.expected_cash_paise),
    ...figure('counted', 'venueSmartPos.summary.counted', shift.counted_cash_paise),
    ...(shift.difference_paise === null ? [] : [row('difference', 'venueSmartPos.summary.difference', venuePosDifferenceText(t, shift.difference_paise, money))]),
  ];
}

/** Rows as plain lines, for a share sheet. */
export const venuePosRowsText = (title: string, rows: readonly VenuePosRow[]): string =>
  [title, '', ...rows.map(({ label, value }) => `${label}: ${value}`)].join('\n');

/** One row of the activity log, as VenuePosEvent answers it. */
export interface VenuePosEventRow {
  type: string;
  actor: string;
  approved_by: string | null;
  order_no: string | null;
  amount_paise: number | null;
}

/** What happened, e.g. "Bill paid · #033 · ₹560". */
export const venuePosEventTitle = (t: Translate, event: Readonly<VenuePosEventRow>, money: VenuePosFormat['money']): string =>
  [t(`venueSmartPos.activity.type.${event.type}`), event.order_no, event.amount_paise === null ? null : money(event.amount_paise)].filter(Boolean).join(' · ');

/** Who did it, and the manager who approved it when one did. */
export const venuePosEventActor = (t: Translate, event: Readonly<VenuePosEventRow>): string =>
  event.approved_by ? t('venueSmartPos.activity.approvedBy', { vars: { actor: event.actor, name: event.approved_by } }) : event.actor;

/** The venue's GST on counter bills, in words. */
export function venuePosTaxText(t: Translate, taxMode: string, gstPct: number): string {
  if (gstPct === 0) return t('venueSmartPos.tax.none');
  return t(taxMode === 'INCLUSIVE' ? 'venueSmartPos.tax.inclusive' : 'venueSmartPos.tax.exclusive', { vars: { pct: gstPct } });
}
