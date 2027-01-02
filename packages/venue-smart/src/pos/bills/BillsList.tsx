import { useMemo, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { Box, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import type { VenuePosOrderStatus } from '@duncit/gql-types';
import { DuncitTable, clientTableFetch, dateColumn, type DuncitColumn, type TableFetch } from '@duncit/table';
import { DuncitTabs, tabPanelProps } from '@duncit/tabs';
import { VENUE_POS_BILL_PERIODS, VENUE_POS_BILLS_PAGE, VENUE_POS_SEARCH_MAX, venuePosBillsSince, venuePosPeriodKey, type VenuePosBillPeriod } from '@duncit/utils';
import { POS_ORDERS } from '../pos.documents';
import type { PosOrderRow } from '../pos.types';
import { ORDER_TYPE_KEY } from '../bill/orderType';
import { useVenueSmartCopy } from '../shared/copy';
import LoadState from '../shared/LoadState';
import { useReread } from '../../common/host';
import { asShown, moneyValues } from '../shared/columns';
import { useToolTab, type ToolTabControl } from '../shared/useToolTab';

interface Props {
  venueId: string;
  symbol: string;
  onOpen: (orderId: string) => void;
  /** The host's URL-held tab, if it keeps one. */
  tab?: ToolTabControl;
}

const TAB_PREFIX = 'pos-bills';
const STATUSES: readonly VenuePosOrderStatus[] = ['OPEN', 'HELD', 'PAID', 'VOID'];
const isLive = (status: VenuePosOrderStatus) => status === 'OPEN' || status === 'HELD';
const COUNT_KEY = { OPEN: 'open', HELD: 'held', PAID: 'paid', VOID: 'void' } as const;
const getRowId = (row: PosOrderRow) => row.id;
const rowsOf = (data?: { venuePosOrders: { items: PosOrderRow[] } }) => data?.venuePosOrders.items ?? [];
const searchOf = (row: PosOrderRow) => [row.order_no, row.table_label].filter(Boolean).join(' ');

/** The bills by state — open, held, paid, voided — each tab with its count, the closed ones as far back as picked; a row puts that bill on the desk. */
export default function BillsList({ venueId, symbol, onOpen, tab }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const client = useApolloClient();
  const [period, setPeriod] = useState<VenuePosBillPeriod>('TODAY');
  const plain = useMemo(() => {
    const closed = period === 'TODAY' ? '' : '_SINCE';
    const tabKey = (status: VenuePosOrderStatus, suffix: string) => `venueSmartWebPos.bills.${status}${suffix}`;
    return STATUSES.map((status) => ({ value: status, label: t(tabKey(status, isLive(status) ? '' : closed)), testId: `pos-bills-tab-${status}` }));
  }, [t, period]);
  const tabs = useToolTab<VenuePosOrderStatus>({ items: plain, fallback: 'OPEN', control: tab });
  const variables = useMemo(
    () => ({ venue_id: venueId, status: tabs.value, since: venuePosBillsSince(period, new Date()), page_size: VENUE_POS_BILLS_PAGE }),
    [venueId, tabs.value, period],
  );
  const { data, previousData, error, refetch } = useQuery(POS_ORDERS, { variables, fetchPolicy: 'cache-and-network' });
  const counts = (data ?? previousData)?.venuePosOrders.counts;
  const items = counts ? plain.map((item) => ({ ...item, label: `${item.label} (${counts[COUNT_KEY[item.value]]})` })) : plain;
  const rows = useMemo(() => rowsOf(data), [data]);
  const total = data?.venuePosOrders.total ?? 0;
  const open = isLive(tabs.value);

  const columns = useMemo<DuncitColumn<PosOrderRow>[]>(
    () => [
      { field: 'order_no', headerName: t('venueSmartWebPos.bills.colNo'), width: 110, type: 'text', valueGetter: (row) => row.order_no },
      { field: 'type', headerName: t('venueSmartWebPos.bills.colType'), width: 120, type: 'text', ...asShown<PosOrderRow>((row) => t(ORDER_TYPE_KEY[row.type])) },
      { field: 'table_label', headerName: t('venueSmartWebPos.bills.colTable'), width: 100, type: 'text', valueGetter: (row) => row.table_label ?? '' },
      { field: 'total_paise', headerName: t('venueSmartWebPos.bills.colTotal'), width: 120, type: 'number', ...moneyValues<PosOrderRow>((row) => row.total_paise, symbol) },
      { field: 'due_paise', headerName: t('venueSmartWebPos.bills.colDue'), width: 120, type: 'number', hide: !open, ...moneyValues<PosOrderRow>((row) => row.due_paise, symbol) },
      dateColumn<PosOrderRow>({ field: 'created_at', headerName: t('venueSmartWebPos.bills.colTime'), width: 170, hide: false }),
    ],
    [t, symbol, open],
  );
  const fetchRows = useMemo<TableFetch<PosOrderRow>>(() => {
    const here = clientTableFetch(rows, searchOf, columns);
    if (total <= rows.length) return here;
    // More bills than were read: a search asks the server, which looks through all of them.
    return async (q) => {
      const search = q.search.trim().slice(0, VENUE_POS_SEARCH_MAX);
      if (search === '') return here(q);
      const found = await client.query({ query: POS_ORDERS, variables: { ...variables, search }, fetchPolicy: 'network-only' });
      return clientTableFetch(rowsOf(found.data), searchOf, columns)({ ...q, search: '' });
    };
  }, [rows, total, columns, client, variables]);

  return (
    <Stack spacing={1} component="section" aria-labelledby="pos-bills-heading" data-testid="pos-bills">
      <Typography variant="h6" component="h2" id="pos-bills-heading">
        {t('venueSmartWebPos.bills.heading')}
      </Typography>
      <DuncitTabs {...tabs} items={items} idPrefix={TAB_PREFIX} aria-label={t('venueSmartWebPos.bills.tabsLabel')} searchable={false} />
      <Box {...tabPanelProps(TAB_PREFIX, tabs.value)}>
        {open ? null : (
          <ToggleButtonGroup
            exclusive
            size="small"
            value={period}
            onChange={(_, next: VenuePosBillPeriod | null) => {
              if (next) setPeriod(next);
            }}
            aria-label={t('venueSmartPos.home.periodLabel')}
            sx={{ mb: 1 }}
          >
            {VENUE_POS_BILL_PERIODS.map((each) => (
              <ToggleButton key={each} value={each} data-testid={`pos-bills-period-${each}`}>
                {t(venuePosPeriodKey(each))}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}
        <LoadState loading={!data} error={data ? null : error} onRetry={reread(refetch, 'pos.bills')} testId="pos-bills">
          <DuncitTable
            key={tabs.value}
            tableId={`venue-smart-pos-bills-${tabs.value.toLowerCase()}`}
            columns={columns}
            fetchRows={fetchRows}
            getRowId={getRowId}
            onRowClick={(row) => onOpen(row.id)}
            emptyText={t('venueSmartWebPos.bills.empty')}
            searchPlaceholder={t('venueSmartWebPos.bills.search')}
            ariaLabel={t('venueSmartWebPos.bills.heading')}
          />
          {total > rows.length ? (
            <Typography variant="body2" color="text.secondary" data-testid="pos-bills-latest">
              {t('venueSmartPos.home.latest', { vars: { shown: rows.length, total } })}
            </Typography>
          ) : null}
        </LoadState>
      </Box>
    </Stack>
  );
}
