import type { Types } from 'mongoose';
import type { IStoreCart, IStoreCartSet } from './storeCart.model';
import { StoreComboModel, liveCombo, type IStoreCombo } from './storeCombo.model';
import type { StoreLine } from './store.pricing';

/** A combo the shopper put in the cart as one set, and how many of it the cart still holds in full. */
export interface HeldSet {
  combo: IStoreCombo;
  qty: number;
}

type SetPart = { product_id: Types.ObjectId | string; variant_id: string };

const partKey = (part: SetPart) => `${String(part.product_id)}:${part.variant_id}`;

/**
 * The sets a cart really holds. A set needs its combo to be live and every unit
 * of it to be in the cart, each unit counting towards one set only; anything
 * else lets go of its products, which stay in the cart as ordinary ones.
 */
export function heldSets(cart: Pick<IStoreCart, 'items' | 'sets'>, combos: readonly IStoreCombo[]): HeldSet[] {
  const left = new Map(cart.items.map((item) => [partKey(item), item.qty]));
  const inCart = (part: SetPart) => left.get(partKey(part)) ?? 0;
  const byId = new Map(combos.map((combo) => [String(combo._id), combo]));
  return cart.sets.flatMap((set) => {
    const combo = byId.get(String(set.combo_id));
    if (!combo) return [];
    const qty = Math.min(set.qty, ...combo.items.map((item) => Math.floor(inCart(item) / item.qty)));
    if (qty <= 0) return [];
    for (const item of combo.items) left.set(partKey(item), inCart(item) - item.qty * qty);
    return [{ combo, qty }];
  });
}

/** The cart's sets, against the combos as they stand now. */
export async function loadHeldSets(cart: IStoreCart): Promise<HeldSet[]> {
  if (cart.sets.length === 0) return [];
  const combos = await StoreComboModel.find({ ...liveCombo(), _id: { $in: cart.sets.map((set) => set.combo_id) } }).lean<IStoreCombo[]>();
  return heldSets(cart, combos);
}

/** Units of one product the sets hold: its quantity may not go below this. */
export function unitsInSets(held: readonly HeldSet[], part: SetPart): number {
  return held.reduce((sum, { combo, qty }) => {
    const own = combo.items.find((item) => partKey(item) === partKey(part));
    return sum + (own ? own.qty * qty : 0);
  }, 0);
}

/** Held sets as the cart document keeps them, with `change` more (or fewer) of one combo. */
export function setsWith(held: readonly HeldSet[], comboId: string, change: number): IStoreCartSet[] {
  const kept = held.map(({ combo, qty }) => ({ combo_id: combo._id, qty: String(combo._id) === comboId ? qty + change : qty }));
  return kept.filter((set) => set.qty > 0);
}

/** A held set as the storefront draws it: its products under one name, each with the units that belong to the set. */
export const heldSetOut = ({ combo, qty }: HeldSet, lines: readonly StoreLine[]) => ({
  combo_id: String(combo._id),
  name: combo.name,
  slug: combo.slug,
  quantity: qty,
  items: combo.items.flatMap((item) => {
    const own = lines.filter((line) => partKey(line) === partKey(item));
    return own.map((line) => ({ product_id: line.product_id, variant_id: line.variant_id, quantity: item.qty * qty, image_url: line.cover_url }));
  }),
});
