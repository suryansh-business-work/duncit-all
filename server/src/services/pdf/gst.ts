import { VENUE_GSTIN_PATTERN } from '@modules/venues/venue/venue.constants';
import { roundAmount as round2 } from '@utils/money';

/**
 * What a document may say about GST. It only words and lays out tax that was
 * already charged: no amount is ever worked out afresh here.
 *
 * A supplier with no GSTIN may not collect tax (CGST Act s.32) or issue a tax
 * invoice (s.31), so its document is a plain invoice that names no tax. With a
 * GSTIN and tax charged it is a tax invoice (CGST Rules, rule 46): CGST + SGST
 * (UTGST in a union territory without a legislature) when the place of supply
 * is in the supplier's state, IGST when it is not.
 */

/** GST state codes (the first two digits of every GSTIN), with the ISO code and other spellings we store. */
const STATES: ReadonlyArray<readonly [code: string, name: string, ...aliases: string[]]> = [
  ['01', 'Jammu and Kashmir', 'JK'],
  ['02', 'Himachal Pradesh', 'HP'],
  ['03', 'Punjab', 'PB'],
  ['04', 'Chandigarh', 'CH'],
  ['05', 'Uttarakhand', 'UT', 'UK', 'Uttaranchal'],
  ['06', 'Haryana', 'HR'],
  ['07', 'Delhi', 'DL', 'New Delhi', 'NCT of Delhi'],
  ['08', 'Rajasthan', 'RJ'],
  ['09', 'Uttar Pradesh', 'UP'],
  ['10', 'Bihar', 'BR'],
  ['11', 'Sikkim', 'SK'],
  ['12', 'Arunachal Pradesh', 'AR'],
  ['13', 'Nagaland', 'NL'],
  ['14', 'Manipur', 'MN'],
  ['15', 'Mizoram', 'MZ'],
  ['16', 'Tripura', 'TR'],
  ['17', 'Meghalaya', 'ML'],
  ['18', 'Assam', 'AS'],
  ['19', 'West Bengal', 'WB'],
  ['20', 'Jharkhand', 'JH'],
  ['21', 'Odisha', 'OR', 'OD', 'Orissa'],
  ['22', 'Chhattisgarh', 'CT', 'CG'],
  ['23', 'Madhya Pradesh', 'MP'],
  ['24', 'Gujarat', 'GJ'],
  ['26', 'Dadra and Nagar Haveli and Daman and Diu', 'DH', 'DN', 'DD'],
  ['27', 'Maharashtra', 'MH'],
  ['29', 'Karnataka', 'KA'],
  ['30', 'Goa', 'GA'],
  ['31', 'Lakshadweep', 'LD'],
  ['32', 'Kerala', 'KL'],
  ['33', 'Tamil Nadu', 'TN'],
  ['34', 'Puducherry', 'PY', 'Pondicherry'],
  ['35', 'Andaman and Nicobar Islands', 'AN'],
  ['36', 'Telangana', 'TG', 'TS'],
  ['37', 'Andhra Pradesh', 'AP'],
  ['38', 'Ladakh', 'LA'],
];

const UT_GST_CODES = new Set(['04', '26', '31', '35', '38']);

export interface GstState {
  code: string;
  name: string;
}

const key = (value: string) => value.trim().toLowerCase().replaceAll('&', 'and').replaceAll(/\s+/g, ' ');

const BY_KEY: ReadonlyMap<string, GstState> = new Map(
  STATES.flatMap(([code, name, ...aliases]) =>
    [code, name, ...aliases].map((spelling) => [key(spelling), { code, name }] as const)
  )
);

/** The state a name, ISO code or GST code stands for; null when it is none we know. */
export const gstState = (value?: string | null): GstState | null => BY_KEY.get(key(value ?? '')) ?? null;

const gstinOf = (gstin?: string | null) => (gstin ?? '').trim().toUpperCase();

export const hasGstin = (gstin?: string | null): boolean => VENUE_GSTIN_PATTERN.test(gstinOf(gstin));

/** The state the GSTIN is registered in. */
export const gstinState = (gstin?: string | null): GstState | null =>
  hasGstin(gstin) ? gstState(gstinOf(gstin).slice(0, 2)) : null;

/** A tax invoice needs both a GSTIN and tax charged; anything less is a plain invoice. */
export const isTaxInvoice = (gstPct: number, gstin?: string | null): boolean => gstPct > 0 && hasGstin(gstin);

/** An admin's title, unless it claims to be a tax invoice on a document that cannot be one. */
export const plainTitle = (title: string): string => (/tax\s*invoice/i.test(title) ? 'INVOICE' : title);

export const stateLabel = (state: GstState): string => `${state.name} (${state.code})`;

/** A rate for print: a bill mixing rates stores one blended figure with many decimals. */
export const pctLabel = (pct: number): string => `${Number(pct.toFixed(2))}%`;

export interface TaxLine {
  label: string;
  amount: number;
}

/** The two halves of tax on a supply within one state or union territory. */
export function intraStateLines(pct: number, cgst: number, sgst: number, state: GstState | null): TaxLine[] {
  const local = state && UT_GST_CODES.has(state.code) ? 'UTGST' : 'SGST';
  return [
    { label: `CGST (${pctLabel(pct / 2)})`, amount: cgst },
    { label: `${local} (${pctLabel(pct / 2)})`, amount: sgst },
  ];
}

export interface TaxSplitInput {
  amount: number;
  pct: number;
  supplierGstin: string;
  /** Where the supply is made, as stored. Unknown reads as the supplier's own state (IGST Act s.12(2)(b)). */
  placeOfSupply?: string;
}

/** The tax already charged, named the way the place of supply requires. The lines add up to `amount` exactly. */
export function taxSplit({ amount, pct, supplierGstin, placeOfSupply }: TaxSplitInput): {
  place: GstState | null;
  lines: TaxLine[];
} {
  const home = gstinState(supplierGstin);
  const place = gstState(placeOfSupply) ?? home;
  if (place && home && place.code !== home.code) return { place, lines: [{ label: `IGST (${pctLabel(pct)})`, amount }] };
  const cgst = round2(amount / 2);
  return { place, lines: intraStateLines(pct, cgst, round2(amount - cgst), place) };
}
