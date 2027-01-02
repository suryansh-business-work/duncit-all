import type { ReactNode } from 'react';

import { Reveal } from './Reveal';

/** Only the first screenful rises; anything further is just there. */
const PLACES = 6;

/**
 * One entry of a list, arriving in its turn: fade and rise on the native driver.
 * mWeb twin: `RISE_CHILDREN_SX` on the list's parent.
 */
export function RiseItem({ index, children }: Readonly<{ index: number; children: ReactNode }>) {
  return <Reveal enter={index < PLACES ? index : undefined}>{children}</Reveal>;
}
