import { useCallback, useMemo, useRef, useState } from 'react';
import { POS_MAX_QTY } from '@duncit/venue-food/pos';

import { sameItem, type CartLine, type NewCartLine } from './cart';

/** The lines being rung up: add (the same pick adds to its line), change a quantity (0 takes it off), or start from a bill. */
export function useCart(initial: readonly CartLine[] = []) {
  const [lines, setLines] = useState<CartLine[]>(() => [...initial]);
  const next = useRef(0);

  const add = useCallback((line: NewCartLine) => {
    setLines((current) => {
      const index = current.findIndex((item) => sameItem(item, line));
      if (index < 0) {
        next.current += 1;
        return [...current, { ...line, key: `new-${next.current}` }];
      }
      return current.map((item, at) =>
        at === index ? { ...item, qty: Math.min(item.qty + line.qty, POS_MAX_QTY) } : item,
      );
    });
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    setLines((current) =>
      qty < 1
        ? current.filter((item) => item.key !== key)
        : current.map((item) =>
            item.key === key ? { ...item, qty: Math.min(qty, POS_MAX_QTY) } : item,
          ),
    );
  }, []);

  return useMemo(() => ({ lines, add, setQty }), [lines, add, setQty]);
}
