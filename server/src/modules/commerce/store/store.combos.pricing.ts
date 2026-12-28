import type { IStoreCombo } from './storeCombo.model';
import { round2 } from './store.shared';

/** The offer half of a combo: what a full set costs less by. */
export type ComboOffer = Pick<IStoreCombo, 'offer_type' | 'offer_value'>;

/** The part of a priced cart line a combo reads. */
export interface ComboLine {
  product_id: string;
  variant_id: string;
  quantity: number;
  unit_cost: number;
}

export interface AppliedCombo {
  combo_id: string;
  name: string;
  slug: string;
  /** How many full sets the cart carries. */
  times: number;
  saving: number;
}

export interface CombosOnCart {
  discount: number;
  applied: AppliedCombo[];
  /** What a coupon may still come off, for each line in the order given. */
  coupon_base: number[];
}

/** Whole rupees off one set, like every other store discount; never below nothing. */
export function comboSaving(offer: ComboOffer, setPrice: number): number {
  const off = offer.offer_type === 'PERCENT' ? (setPrice * Math.min(100, offer.offer_value)) / 100 : setPrice - offer.offer_value;
  return Math.max(0, Math.floor(round2(off)));
}

interface SetPart {
  line: number;
  qty: number;
}

/** Where each product of the set sits in the cart, or null when one is missing. */
function partsOf(combo: IStoreCombo, lines: readonly ComboLine[]): SetPart[] | null {
  const parts = combo.items.map((item) => ({
    line: lines.findIndex((l) => l.product_id === String(item.product_id) && l.variant_id === item.variant_id),
    qty: item.qty,
  }));
  return parts.length > 0 && parts.every((part) => part.line >= 0) ? parts : null;
}

/**
 * The combos a cart earns. A unit counts towards one set only, so two combos
 * sharing a product never both take money off the same pack; the combo that
 * saves the shopper most is matched first.
 *
 * Unless the operator allows it, units sold at a combo price are left out of
 * what a coupon may come off; with it allowed, the coupon sees them at the
 * combo price.
 */
export function combosOnCart(combos: readonly IStoreCombo[], lines: readonly ComboLine[]): CombosOnCart {
  const left = lines.map((l) => l.quantity);
  const coupon_base = lines.map((l) => round2(l.unit_cost * l.quantity));
  const offers = combos
    .map((combo) => {
      const parts = partsOf(combo, lines);
      const setPrice = round2((parts ?? []).reduce((sum, part) => sum + lines[part.line].unit_cost * part.qty, 0));
      return { combo, parts: parts ?? [], setPrice, saving: comboSaving(combo, setPrice) };
    })
    .filter((offer) => offer.parts.length > 0 && offer.saving > 0)
    .sort((a, b) => b.saving - a.saving);

  const applied: AppliedCombo[] = [];
  for (const { combo, parts, setPrice, saving } of offers) {
    const times = Math.min(...parts.map((part) => Math.floor(left[part.line] / part.qty)));
    if (times <= 0) continue;
    for (const part of parts) {
      const value = lines[part.line].unit_cost * part.qty * times;
      left[part.line] -= part.qty * times;
      const taken = combo.allow_coupon ? (saving * times * value) / (setPrice * times) : value;
      coupon_base[part.line] = round2(coupon_base[part.line] - taken);
    }
    applied.push({ combo_id: String(combo._id), name: combo.name, slug: combo.slug, times, saving: saving * times });
  }
  return { discount: applied.reduce((sum, a) => sum + a.saving, 0), applied, coupon_base };
}
