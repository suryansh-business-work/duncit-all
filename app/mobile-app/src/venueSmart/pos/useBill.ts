import { useCallback } from 'react';

import type { VsPosBillQuery } from '@/generated/graphql/graphql';

import { VsPosBillDocument } from './queries';
import { usePosLoad } from './usePosLoad';
import { usePosRequest } from './usePosRequest';
import { useReloadOnFocus } from './useReloadOnFocus';

/** A bill as its screens read it: the bill, when it was paid and what its receipt prints. */
export type PosBillView = VsPosBillQuery['venuePosOrder'];

/** One bill, read again when its screen comes back into view. */
export function useBill(orderId: string, where: string) {
  const request = usePosRequest();
  const fetcher = useCallback(
    async () => (await request(VsPosBillDocument, { id: orderId })).venuePosOrder,
    [request, orderId],
  );
  const load = usePosLoad(fetcher, where);
  useReloadOnFocus(load.reload);
  return load;
}
