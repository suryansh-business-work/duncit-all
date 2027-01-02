import type { ReactNode } from 'react';

import { Reveal } from './Reveal';

const FILL = { flex: 1 } as const;

/**
 * A whole page body that fills its frame, fading and rising once as it arrives;
 * shown at once to a reader who asked for less motion.
 */
export function PageRise({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Reveal enter={0} style={FILL}>
      {children}
    </Reveal>
  );
}
