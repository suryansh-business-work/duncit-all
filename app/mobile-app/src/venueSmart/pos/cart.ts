import { posBill, type PosBill } from '@duncit/venue-food/pos';

import {
  FoodTaxMode,
  type VenuePosLineInput,
  type VsPosBillFragment,
} from '@/generated/graphql/graphql';

/** One picked modifier with its price, for the bill preview. */
export interface CartPick {
  group: string;
  option: string;
  price_paise: number;
}

/** One line of the bill being rung up, before the server prices it. */
export interface CartLine {
  key: string;
  /** An unsent line already on the bill, being edited. */
  line_id?: string;
  dish_id: string;
  name: string;
  size: string | null;
  modifiers: readonly CartPick[];
  note: string;
  qty: number;
  /** The dish's or the size's price. */
  unit_paise: number;
}

export type NewCartLine = Omit<CartLine, 'key'>;

const picksKey = (picks: readonly CartPick[]) =>
  picks
    .map((pick) => `${pick.group}=${pick.option}`)
    .sort((a, b) => a.localeCompare(b))
    .join('|');

/** The same dish picked the same way: one line with a bigger quantity. */
export const sameItem = (a: NewCartLine, b: NewCartLine) =>
  !a.line_id &&
  !b.line_id &&
  a.dish_id === b.dish_id &&
  a.size === b.size &&
  a.note === b.note &&
  picksKey(a.modifiers) === picksKey(b.modifiers);

/** One unit of a line: its price and every modifier's. */
export const unitPaise = (line: Pick<CartLine, 'unit_paise' | 'modifiers'>) =>
  line.modifiers.reduce((total, pick) => total + pick.price_paise, line.unit_paise);

export const cartCount = (lines: readonly CartLine[]) =>
  lines.reduce((total, line) => total + line.qty, 0);

/** A preview of the bill with the shared POS math; the server's total is the truth once it is saved. */
export function cartPreview(
  lines: readonly CartLine[],
  tax: { tax_mode: FoodTaxMode; gst_pct: number },
): PosBill {
  return posBill({
    lines: lines.map((line) => ({
      unit_paise: line.unit_paise,
      modifier_paise: line.modifiers.map((pick) => pick.price_paise),
      qty: line.qty,
    })),
    tax: {
      tax_mode: tax.tax_mode === FoodTaxMode.Exclusive ? 'EXCLUSIVE' : 'INCLUSIVE',
      gst_pct: tax.gst_pct,
    },
  });
}

/** What the server takes: what was picked, never a price. */
export const toLineInputs = (lines: readonly CartLine[]): VenuePosLineInput[] =>
  lines.map((line) => ({
    ...(line.line_id ? { line_id: line.line_id } : {}),
    dish_id: line.dish_id,
    size: line.size,
    modifiers: line.modifiers.map(({ group, option }) => ({ group, option })),
    note: line.note === '' ? null : line.note,
    qty: line.qty,
  }));

/** A bill's unsent lines as the cart starts from them (their price as the server set it). */
export const cartFromBill = (bill: Pick<VsPosBillFragment, 'lines'>): CartLine[] =>
  bill.lines
    .filter((line) => !line.sent && !line.voided)
    .map((line) => ({
      key: line.id,
      line_id: line.id,
      dish_id: line.dish_id,
      name: line.name,
      size: line.size,
      modifiers: line.modifiers.map((pick) => ({
        group: pick.group,
        option: pick.name,
        price_paise: 0,
      })),
      note: line.note ?? '',
      qty: line.qty,
      unit_paise: line.line_paise / line.qty,
    }));
