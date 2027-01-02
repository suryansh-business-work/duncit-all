import { useEffect } from 'react';

import { useVenueFoodOrdering } from '@/components/details/venue-food/VenueFoodOrderingScope';

/** A cart already started opens the full menu. Only mounted inside the food scope. */
export function CartOpensMenu({ onOpen }: Readonly<{ onOpen: () => void }>) {
  const { cart } = useVenueFoodOrdering();
  const started = cart.lines.length > 0;
  useEffect(() => {
    if (started) onOpen();
  }, [started, onOpen]);
  return null;
}
