import { useState } from 'react';
import { posFirstShare, posItemsShare, posShareItems, posSharesFor } from '@duncit/venue-food/pos';
import type { PosOrder } from '../pos.types';

/** All at once, an equal share ("2" is 1 of 2), or the items this guest had. Any other amount is typed into the box. */
export type SplitBy = 'all' | 'items' | `${number}`;

interface Choice {
  by: SplitBy;
  /** The ids of the items this guest pays for. */
  picked: readonly string[];
}
const ALL: Choice = { by: 'all', picked: [] };

/**
 * How the bill is split, and what this payment starts from: everything due, an
 * equal share, or the items picked (with the same share of the discount and
 * tax). The choice belongs to one version of the bill, so after a payment the
 * next guest starts from all that is left.
 */
export function useSplit(order: PosOrder) {
  const [choice, setChoice] = useState<Choice & { version: number }>({ version: order.version, ...ALL });
  const { by, picked } = choice.version === order.version ? choice : ALL;
  const choose = (next: Choice) => setChoice({ version: order.version, ...next });
  const due = order.due_paise;
  const items = posShareItems(order);
  const shares = posSharesFor(due);

  const amountNow = () => {
    if (by === 'items') return posItemsShare(order, picked);
    return shares.includes(Number(by)) ? posFirstShare(due, Number(by)) : due;
  };

  return {
    by,
    setBy: (next: SplitBy) => choose({ by: next, picked }),
    shares,
    items,
    /** One item has nothing to split, and neither has a bill whose items are all covered. */
    byItem: items.length > 1 && items.some((item) => !item.taken),
    picked,
    toggle: (lineId: string) => choose({ by, picked: picked.includes(lineId) ? picked.filter((id) => id !== lineId) : [...picked, lineId] }),
    /** 0 while no item is picked yet. */
    amount: amountNow(),
    /** The items this payment is for, so no other payment is taken for them. */
    lineIds: by === 'items' ? [...picked] : undefined,
  };
}

export type Split = ReturnType<typeof useSplit>;
