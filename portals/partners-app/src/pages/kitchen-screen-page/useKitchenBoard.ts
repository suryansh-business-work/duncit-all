import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useTranslation } from '@duncit/shell';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import {
  foodOrderStatusLabel,
  isKitchenSessionEnded,
  KITCHEN_BOARD_POLL_MS,
  kitchenClockSkew,
  parseApiError,
  type VenueFoodOrderStatus,
  type VenueKitchenOrder,
} from '@duncit/utils';
import { MOVE_VENUE_KITCHEN_ORDER, VENUE_KITCHEN_BOARD } from './kitchen.documents';

/** How often the waits on the cards tick between polls. */
const CLOCK_TICK_MS = 30_000;

const LOGGER = logs.portal['partners-app'];

/**
 * A signed-in screen's live board: asked again every few seconds, its waits
 * counted on the SERVER's clock (a TV's own clock is often minutes out), the
 * last good board kept on screen while the network is down, and a new order
 * announced to assistive technology as it arrives. A sign-in the owner ended
 * hands the screen back to its sign-in.
 */
export function useKitchenBoard(session: string, onSessionEnded: () => void) {
  const { t } = useTranslation();
  const { data, previousData, error, refetch } = useQuery(VENUE_KITCHEN_BOARD, {
    variables: { session },
    pollInterval: KITCHEN_BOARD_POLL_MS,
    fetchPolicy: 'network-only',
  });
  const [moveOrder] = useMutation(MOVE_VENUE_KITCHEN_ORDER);
  const board = data?.venueKitchenBoard ?? previousData?.venueKitchenBoard ?? null;
  const ended = isKitchenSessionEnded(error);

  useEffect(() => {
    if (ended) onSessionEnded();
  }, [ended, onSessionEnded]);

  // The skew is measured when a board arrives; the tick only moves the waits on between polls.
  const skew = useMemo(() => (board ? kitchenClockSkew(board.server_time, Date.now()) : 0), [board]);
  const [deviceNow, setDeviceNow] = useState(() => Date.now());
  useEffect(() => {
    setDeviceNow(Date.now());
    const timer = globalThis.setInterval(() => setDeviceNow(Date.now()), CLOCK_TICK_MS);
    return () => globalThis.clearInterval(timer);
  }, [board]);

  const announcement = useNewOrderAnnouncement(board?.orders, t);

  const [movingId, setMovingId] = useState<string | null>(null);
  const move = useCallback(
    async (order: VenueKitchenOrder, next: VenueFoodOrderStatus) => {
      setMovingId(order.id);
      try {
        await moveOrder({ variables: { session, order_id: order.id, status: next } });
        notifySuccess(
          t('venueFoodOwner.orders.advanced', { vars: { no: order.order_no, status: foodOrderStatusLabel(t, next) } }),
        );
      } catch (failure) {
        if (isKitchenSessionEnded(failure)) {
          onSessionEnded();
          return;
        }
        // Usually somebody on another screen moved it first — the reload shows where it is now.
        notifyError(parseApiError(failure));
      } finally {
        setMovingId(null);
      }
      fireAndForget(refetch(), LOGGER, 'kitchen-screen', 'board.refetch');
    },
    [moveOrder, onSessionEnded, refetch, session, t],
  );

  return {
    board,
    loading: !board && !error,
    /** Showing an older board because the last read failed (and not because the sign-in ended). */
    offline: Boolean(error) && !ended,
    failure: error && !ended && !board ? parseApiError(error) : null,
    nowMs: deviceNow + skew,
    announcement,
    move,
    movingId,
    retry: () => fireAndForget(refetch(), LOGGER, 'kitchen-screen', 'board.retry'),
  };
}

/**
 * "New order F-1001" for a screen reader, each time an order the screen had not
 * seen arrives. The first board read announces nothing: those orders were
 * already waiting when the screen opened.
 */
function useNewOrderAnnouncement(
  orders: readonly VenueKitchenOrder[] | undefined,
  t: ReturnType<typeof useTranslation>['t'],
) {
  const seen = useRef<Set<string> | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!orders) return;
    const ids = new Set(orders.map((order) => order.id));
    const known = seen.current;
    seen.current = ids;
    if (!known) return;
    const fresh = orders.filter((order) => !known.has(order.id));
    if (fresh.length > 0) {
      setMessage(fresh.map((order) => t('venueFoodOwner.board.newOrder', { vars: { no: order.order_no } })).join('. '));
    }
  }, [orders, t]);
  return message;
}
