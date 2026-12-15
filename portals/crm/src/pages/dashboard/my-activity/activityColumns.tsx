import type { CrmLeadsDashboardBucket } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import { formatDay } from '@duncit/datetime';
import { crmActivityMonthLabel } from '@duncit/utils';
import type { ActivityPoint } from '../../../api/myActivity.gql';

/** The server answers DAY up to two months and MONTH past that (it never draws weeks here). */
export type ActivityBucket = CrmLeadsDashboardBucket;

/** A point's period as shown: the day in the admin's date format, or the month by name. */
export const periodText = (period: string, bucket: ActivityBucket) => (bucket === 'DAY' ? formatDay(period) : crmActivityMonthLabel(period));

const count = (field: 'calls' | 'status_changes' | 'manual_logs', t: Translate): DuncitColumn<ActivityPoint> => ({
  field,
  headerName: t(`crmMyActivity.column.${field}`),
  type: 'number',
  width: 150,
});

/** One row per day (or month): what the person did in it. */
export const activityColumns = (t: Translate, bucket: ActivityBucket): DuncitColumn<ActivityPoint>[] => [
  {
    field: 'period',
    headerName: t(bucket === 'DAY' ? 'crmMyActivity.column.day' : 'crmMyActivity.column.month'),
    type: 'text',
    flex: 1,
    minWidth: 160,
    valueGetter: (row) => periodText(row.period, bucket),
  },
  count('calls', t),
  count('status_changes', t),
  count('manual_logs', t),
];
