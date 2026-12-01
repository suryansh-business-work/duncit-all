import { useState } from 'react';

import { useRowTicks } from '@/features/list-tools';

/**
 * Ticking leads on a listing: on from the page tools (nothing ticked yet) or by
 * selecting one card, off once it is cancelled or the last tick is cleared.
 * Ticks belong to the view they were made in (search, filters, order, nearby).
 */
export function useLeadSelection(variables: object) {
  const ticks = useRowTicks(JSON.stringify(variables));
  const [started, setStarted] = useState(false);
  return {
    ticks,
    selecting: started || ticks.count > 0,
    start: () => setStarted(true),
    stop: () => {
      setStarted(false);
      ticks.clear();
    },
  };
}

export type LeadSelection = ReturnType<typeof useLeadSelection>;
