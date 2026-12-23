import { useQuery } from '@apollo/client/react';
import { KITCHEN_BOARD_POLL_MS } from '@duncit/utils';
import { useReread } from '../common/host';
import { footfallVars, salesVars, type InsightWindow } from '../insights/insightWindow';
import { WEB_FOOTFALL, WEB_SALES_REPORT } from '../insights/insights.documents';
import { ORDERS_BOARD } from '../kitchen/board.documents';
import { WEB_FLOOR_TABLES } from '../tables/tables.documents';

/** How often the figures, the floor and the sales are read again while the Live Desk is open; waiting orders follow the kitchen board's own pace. */
export const LIVE_DESK_REFRESH_MS = 30_000;

/** What each part of the desk asks the server for: a part whose flag is off is never read. */
export interface LiveDeskReads {
  footfall: boolean;
  tables: boolean;
  sales: boolean;
  orders: boolean;
}

/** One read as a panel needs it: what came, what failed, and how to try again. */
export interface LiveRead<T> {
  data: T | undefined;
  error: unknown;
  retry: () => void;
}

interface Args {
  venueId: string;
  window: InsightWindow;
  timeZone: string;
  reads: LiveDeskReads;
}

const read = <T>(data: T | undefined, error: unknown, retry: () => void): LiveRead<T> => ({ data, error, retry });

const LIVE = { fetchPolicy: 'cache-and-network', pollInterval: LIVE_DESK_REFRESH_MS } as const;

/** The venue right now, one read for each part, each on its own flag and read again on its own. */
export function useLiveDeskData({ venueId, window, timeZone, reads }: Readonly<Args>) {
  const reread = useReread();
  const footfall = useQuery(WEB_FOOTFALL, { ...LIVE, skip: !reads.footfall, variables: footfallVars(venueId, window, timeZone) });
  const tables = useQuery(WEB_FLOOR_TABLES, { ...LIVE, skip: !reads.tables, variables: { venue_id: venueId } });
  const sales = useQuery(WEB_SALES_REPORT, { ...LIVE, skip: !reads.sales, variables: salesVars(venueId, window, timeZone) });
  const orders = useQuery(ORDERS_BOARD, { fetchPolicy: 'cache-and-network', pollInterval: KITCHEN_BOARD_POLL_MS, skip: !reads.orders, variables: { venue_id: venueId } });
  return {
    footfall: read(footfall.data?.venueFootfall, footfall.error, reread(footfall.refetch, 'liveDesk.footfall')),
    tables: read(tables.data?.venueTables, tables.error, reread(tables.refetch, 'liveDesk.tables')),
    sales: read(sales.data?.venueSalesReport, sales.error, reread(sales.refetch, 'liveDesk.sales')),
    orders: read(orders.data?.venueOrdersBoard, orders.error, reread(orders.refetch, 'liveDesk.orders')),
  };
}
