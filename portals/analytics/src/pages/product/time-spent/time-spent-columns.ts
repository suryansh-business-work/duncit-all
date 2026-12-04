import { formatElapsedMs } from '@duncit/app-settings';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import type { ProductTimeSpentUser } from '../queries';
import type { Translate } from '../labels';

/** Time Spent's members table: each member's time in the period, most first. A row opens their User Analytics. */
export const timeSpentColumns = (
  t: Translate,
  formatDateTime: (date: Date) => string
): Array<DuncitColumn<ProductTimeSpentUser>> => [
  {
    field: 'user_name',
    headerName: t('analytics.product.col.person'),
    type: 'text',
    flex: 1,
    minWidth: 180,
    sortable: false,
    filterable: false,
    cellRenderer: (row) => row.user_name || row.user_id,
  },
  {
    field: 'total_time_ms',
    headerName: t('analytics.product.timeSpent.col.total'),
    type: 'number',
    width: 140,
    cellRenderer: (row) => formatElapsedMs(row.total_time_ms),
  },
  {
    field: 'avg_daily_ms',
    headerName: t('analytics.product.timeSpent.col.avgDaily'),
    type: 'number',
    width: 150,
    cellRenderer: (row) => formatElapsedMs(row.avg_daily_ms),
  },
  { field: 'active_days', headerName: t('analytics.product.timeSpent.col.activeDays'), type: 'number', width: 130 },
  { field: 'sessions', headerName: t('analytics.product.timeSpent.col.sessions'), type: 'number', width: 120 },
  {
    field: 'avg_session_ms',
    headerName: t('analytics.product.timeSpent.col.avgSession'),
    type: 'number',
    width: 150,
    filterable: false,
    cellRenderer: (row) => formatElapsedMs(row.avg_session_ms),
  },
  dateColumn<ProductTimeSpentUser>({
    field: 'last_seen_at',
    headerName: t('analytics.product.timeSpent.col.lastSeen'),
    hide: false,
    width: 180,
    formatDate: formatDateTime,
  }),
];
