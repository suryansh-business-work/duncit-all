import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import type { VenueKotStatus } from '@duncit/gql-types';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { KITCHEN_BOARD_POLL_MS } from '@duncit/utils';
import { useVenueSmartCopy } from '../pos/shared/copy';
import { posErrorCode, posErrorMessage } from '../pos/shared/errors';
import { useSmartHost, useReread } from '../common/host';
import { ORDERS_BOARD, SET_KOT_STATUS, type BoardCard } from './board.documents';

/**
 * The owner's live kitchen board: read again every few seconds while the page
 * is open (Apollo stops when it closes), the last good board kept on screen
 * while the network is down, a new ticket announced to assistive technology,
 * and a ticket moved one step forward on the server.
 */
export function useOrdersBoard(venueId: string) {
  const { t } = useVenueSmartCopy();
  const { logger } = useSmartHost();
  const reread = useReread();
  const { data, previousData, error, refetch } = useQuery(ORDERS_BOARD, {
    variables: { venue_id: venueId },
    pollInterval: KITCHEN_BOARD_POLL_MS,
    fetchPolicy: 'network-only',
    notifyOnNetworkStatusChange: false,
  });
  const [setStatus] = useMutation(SET_KOT_STATUS);
  const board = (data ?? previousData)?.venueOrdersBoard ?? null;
  const [movingId, setMovingId] = useState<string | null>(null);
  const announcement = useNewTicketAnnouncement(board?.cards, t);
  const retry = reread(refetch, 'kitchen.board');

  const move = useCallback(
    async (card: BoardCard, next: VenueKotStatus) => {
      setMovingId(card.id);
      try {
        await setStatus({ variables: { kot_id: card.id, status: next } });
        notifySuccess(t('venueSmartWebPos.kitchen.moved', { vars: { no: card.title, status: t(`venueSmartWebPos.kitchen.${next}`) } }));
      } catch (error_) {
        // Usually another screen moved it first: the reload shows where it is now.
        logger.warn('venue-smart-kitchen', 'ticket.move', { code: posErrorCode(error_) });
        notifyError(posErrorMessage(t, error_));
      } finally {
        setMovingId(null);
      }
      retry();
    },
    [retry, setStatus, t, logger],
  );

  return {
    board,
    error: board ? null : error,
    /** Showing an older board because the last read failed. */
    offline: Boolean(error) && board !== null,
    announcement,
    move,
    movingId,
    retry,
  };
}

/** "New ticket KOT 061" for a screen reader as each ticket arrives; the first board read announces nothing. */
function useNewTicketAnnouncement(cards: readonly BoardCard[] | undefined, t: ReturnType<typeof useVenueSmartCopy>['t']) {
  const seen = useRef<Set<string> | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!cards) return;
    const known = seen.current;
    seen.current = new Set(cards.map((card) => card.id));
    if (!known) return;
    const fresh = cards.filter((card) => !known.has(card.id));
    if (fresh.length > 0) setMessage(fresh.map((card) => t('venueSmartWebPos.kitchen.newTicket', { vars: { no: card.title } })).join('. '));
  }, [cards, t]);
  return message;
}
