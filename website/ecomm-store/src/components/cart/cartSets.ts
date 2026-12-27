import type { StoreCartLine, StoreCartSet } from '../../graphql/cart';
import type { useStoreT } from '../../i18n';

/** A product as one set shows it: the set's own units, plus any extra ones on the first set that has it. */
export interface CartSetRow {
  line: StoreCartLine;
  /** Units that belong to this set. */
  own: number;
  /** Units another set holds, shown there. */
  elsewhere: number;
}

const keyOf = (part: { product_id: string; variant_id: string }) => `${part.product_id}:${part.variant_id}`;

/** The cart as it is drawn: each set with its products inside, then everything that is in no set. */
export function splitCart(lines: readonly StoreCartLine[], sets: readonly StoreCartSet[]) {
  const parts = sets.flatMap((set) => set.items);
  const heldUnits = (key: string) => parts.reduce((sum, part) => (keyOf(part) === key ? sum + part.quantity : sum), 0);
  const shown = new Set<string>();
  const drawn = sets.map((set) => ({
    set,
    rows: set.items.flatMap((item): CartSetRow[] => {
      const key = keyOf(item);
      const line = lines.find((l) => keyOf(l) === key);
      if (!line) return [];
      const others = heldUnits(key) - item.quantity;
      // Extras go with the first set that has the product; a later one shows its own units alone.
      const quantity = shown.has(key) ? item.quantity : line.quantity - others;
      shown.add(key);
      return [{ line: { ...line, quantity, image_url: item.image_url || line.image_url, line_total: line.unit_price * quantity }, own: item.quantity, elsewhere: line.quantity - quantity }];
    }),
  }));
  return { sets: drawn, loose: lines.filter((line) => heldUnits(keyOf(line)) === 0) };
}

/** "1 in the set, 2 extra". */
export function setUnits(t: ReturnType<typeof useStoreT>['t'], own: number, quantity: number): string {
  const extra = quantity - own;
  return [t('ecommStore.combos.own', { count: own }), extra > 0 ? t('ecommStore.combos.extra', { count: extra }) : ''].filter(Boolean).join(', ');
}
