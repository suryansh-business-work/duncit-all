import type { DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import type { DashboardOwner, DashboardTypeRow } from '../../api/leadsDashboard.gql';
import { percentText } from '../leads-funnel/funnelFormat';

const count = <T,>(field: keyof T & string, headerName: string): DuncitColumn<T> => ({ field, headerName, type: 'number', width: 110 });

/** One row per lead type: how many, where they stand and how good they are. */
export const typeColumns = (t: Translate): DuncitColumn<DashboardTypeRow>[] => [
  {
    field: 'entity_type',
    headerName: t('crmLeadsDash.column.type'),
    type: 'text',
    flex: 1,
    minWidth: 160,
    valueGetter: (row) => t(`crmLeadsDash.type.${row.entity_type}`),
  },
  count('total', t('crmLeadsDash.column.total')),
  count('open', t('crmLeadsDash.column.open')),
  count('won', t('crmLeadsDash.column.won')),
  count('lost', t('crmLeadsDash.column.lost')),
  {
    field: 'conversion_rate',
    headerName: t('crmLeadsDash.column.conversion'),
    type: 'number',
    width: 130,
    valueGetter: (row) => percentText(t, row.conversion_rate),
  },
  {
    field: 'avg_quality_score',
    headerName: t('crmLeadsDash.column.avgQuality'),
    type: 'number',
    width: 120,
    valueGetter: (row) => (typeof row.avg_quality_score === 'number' ? String(row.avg_quality_score) : t('crmFunnel.common.noValue')),
  },
];

/** The CRM team members with the most leads. */
export const ownerColumns = (t: Translate): DuncitColumn<DashboardOwner>[] => [
  { field: 'name', headerName: t('crmLeadsDash.column.owner'), type: 'text', flex: 1, minWidth: 180 },
  count('total', t('crmLeadsDash.column.total')),
  count('open', t('crmLeadsDash.column.open')),
  count('won', t('crmLeadsDash.column.won')),
  count('overdue', t('crmLeadsDash.column.overdue')),
];
