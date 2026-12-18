import { useCallback, useState } from 'react';
import { logs } from '@duncit/logs';

import type { VenueKotStatus } from '@/generated/graphql/graphql';
import { errorCode, toErrorMessage } from '@/utils/errors';
import { useTranslation } from '@/hooks/useTranslation';

import { isConflict, ticketName, type BoardCard } from './boardModel';
import { useOrdersApi } from './ordersApi';
import { ORDERS_LOG } from './useOrdersBoard';

/**
 * Moves a ticket one step forward, then reads the board again. Someone else
 * having moved it first (POS_CONFLICT) says so plainly and refreshes the
 * board; any other failure asks to try again. Both are logged. The message
 * names the order, because after a refresh the card may sit in another list.
 */
export function useMoveTicket(reload: () => Promise<void>) {
  const { t } = useTranslation();
  const { moveTicket } = useOrdersApi();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const move = useCallback(
    async (card: BoardCard, next: VenueKotStatus) => {
      setBusyId(card.id);
      setError(null);
      try {
        await moveTicket(card.id, next);
        await reload();
      } catch (failure: unknown) {
        const conflict = isConflict(failure);
        logs.mobileApp.warn(ORDERS_LOG, 'moveTicket', {
          code: errorCode(failure),
          message: toErrorMessage(failure, ''),
          to: next,
        });
        const key = conflict ? 'venueSmartOrders.move.conflict' : 'venueSmartOrders.move.failed';
        setError(t(key, { vars: { ticket: ticketName(card, t) } }));
        if (conflict) await reload();
      } finally {
        setBusyId(null);
      }
    },
    [moveTicket, reload, t],
  );

  return { busyId, error, move };
}
