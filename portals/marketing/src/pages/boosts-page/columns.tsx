import { Chip } from '@mui/material';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import type { SocialBoost } from '@duncit/gql-types';
import type { useTranslation } from '@duncit/app-settings';
import { formatCount, formatCurrency } from '@duncit/utils';
import { STATUS_COLOR, STATUS_KEY, VERDICT_COLOR, VERDICT_KEY, goalOptions, statusOptions } from './labels';

type Translate = ReturnType<typeof useTranslation>['t'];

export function getBoostColumns(formatDate: (date: Date) => string, t: Translate): DuncitColumn<SocialBoost>[] {
  return [
    {
      field: 'caption',
      headerName: t('marketing.boosts.columnPost'),
      type: 'text',
      sortable: false,
      filterable: false,
      minWidth: 220,
      flex: 1,
      valueGetter: (row) => row.caption || row.account_name,
    },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      type: 'enum',
      options: statusOptions(t).filter((option) => option.value !== 'ENDED'),
      sortable: false,
      width: 130,
      cellRenderer: (row) => <Chip size="small" color={STATUS_COLOR[row.status]} label={t(STATUS_KEY[row.status])} />,
      valueGetter: (row) => row.status,
    },
    {
      field: 'verdict',
      headerName: t('marketing.boosts.result'),
      type: 'text',
      sortable: false,
      filterable: false,
      width: 160,
      cellRenderer: (row) => <Chip size="small" variant="outlined" color={VERDICT_COLOR[row.verdict]} label={t(VERDICT_KEY[row.verdict])} />,
      valueGetter: (row) => row.verdict,
    },
    {
      field: 'goal',
      headerName: t('marketing.boosts.goal'),
      type: 'enum',
      options: goalOptions(t),
      sortable: false,
      hide: true,
      width: 190,
      valueGetter: (row) => goalOptions(t).find((option) => option.value === row.goal)?.label,
    },
    {
      field: 'daily_budget',
      headerName: t('marketing.boosts.columnBudget'),
      type: 'number',
      filterable: false,
      width: 110,
      valueGetter: (row) => formatCurrency(row.daily_budget, row.currency),
    },
    {
      field: 'spend',
      headerName: t('marketing.boosts.spend'),
      type: 'number',
      sortable: false,
      filterable: false,
      width: 110,
      valueGetter: (row) => formatCurrency(row.spend, row.currency, 2),
    },
    {
      field: 'reach',
      headerName: t('marketing.boosts.reach'),
      type: 'number',
      sortable: false,
      filterable: false,
      width: 130,
      valueGetter: (row) => formatCount(row.reach),
    },
    {
      field: 'link_clicks',
      headerName: t('marketing.boosts.clicks'),
      type: 'number',
      sortable: false,
      filterable: false,
      width: 110,
      valueGetter: (row) => formatCount(row.link_clicks),
    },
    dateColumn<SocialBoost>({ field: 'end_at', headerName: t('marketing.boosts.columnEnds'), hide: false, width: 160, filterable: false, formatDate }),
    dateColumn<SocialBoost>({ field: 'created_at', headerName: t('shell.common.created'), filterable: false, width: 160, formatDate }),
  ];
}
