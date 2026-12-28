import { useCallback, useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { logs } from '@duncit/logs';

import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { errorCode, toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

import { isFeatureOff, type BoardCard } from './boardModel';
import { useOrdersApi } from './ordersApi';

export const ORDERS_LOG = 'venue-smart-orders';

/** How often the board asks again while it is on screen. */
export const BOARD_POLL_MS = 15_000;

/** Why the last read failed: the feature is switched off, or anything else (with Retry). */
export type BoardProblem = 'failed' | 'off' | null;

export interface OrdersBoard {
  /** The last board that came back; null until the first one does. */
  cards: readonly BoardCard[] | null;
  problem: BoardProblem;
  reload: () => Promise<void>;
}

/**
 * Keeps a read fresh while its screen is in view: again on coming back to it
 * (never on the first view: that one has its own load), and every
 * `everyMs` (the board's own pace unless given) until the screen leaves view.
 */
export function useLiveRefresh(reload: () => void | Promise<void>, everyMs = BOARD_POLL_MS) {
  const focused = useIsFocused();
  const seen = useRef(false);
  useEffect(() => {
    if (!focused) return undefined;
    const again = () => fireAndForget(Promise.resolve(reload()));
    if (seen.current) again();
    seen.current = true;
    const timer = setInterval(again, everyMs);
    return () => clearInterval(timer);
  }, [focused, reload, everyMs]);
}

/**
 * The picked venue's Orders board: loads on mount, on pull-to-refresh, on
 * coming back to the tab and every 15 s while it is open. A failed read keeps
 * the last board on screen and says so; it is logged, never swallowed.
 */
export function useOrdersBoard(venueId: string): OrdersBoard {
  const { loadBoard } = useOrdersApi();
  const [cards, setCards] = useState<readonly BoardCard[] | null>(null);
  const [problem, setProblem] = useState<BoardProblem>(null);
  const load = useCallback(async () => {
    setCards(await loadBoard(venueId));
    setProblem(null);
  }, [loadBoard, venueId]);
  const query = useReloadableQuery(load, {
    onError: (error) => {
      logs.mobileApp.warn(ORDERS_LOG, 'loadBoard', {
        code: errorCode(error),
        message: toErrorMessage(error, ''),
      });
      setProblem(isFeatureOff(error) ? 'off' : 'failed');
    },
  });
  useLiveRefresh(query.refetch);
  return { cards, problem, reload: query.refetch };
}
