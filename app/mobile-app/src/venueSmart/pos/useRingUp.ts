import { useMemo, useState } from 'react';

import type { CartLine } from './cart';
import { hasChoices, type MenuDish } from './dishForm';
import { useCart } from './useCart';

/**
 * Ringing dishes up: the cart, the dish whose choices are open, how many of
 * each dish are on it, and a tap on a dish (straight on, or its choices first).
 */
export function useRingUp(initial: readonly CartLine[] = []) {
  const cart = useCart(initial);
  const [dish, setDish] = useState<MenuDish | null>(null);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    cart.lines.forEach((line) => map.set(line.dish_id, (map.get(line.dish_id) ?? 0) + line.qty));
    return map;
  }, [cart.lines]);

  const pick = (picked: MenuDish) => {
    if (hasChoices(picked)) setDish(picked);
    else
      cart.add({
        dish_id: picked.id,
        name: picked.name,
        size: null,
        modifiers: [],
        note: '',
        qty: 1,
        unit_paise: picked.price_paise,
      });
  };

  return { cart, dish, closeDish: () => setDish(null), counts, pick };
}
