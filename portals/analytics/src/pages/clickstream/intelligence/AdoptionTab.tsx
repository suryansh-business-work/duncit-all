import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Chip, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFeatureAdoptionRow, ClickstreamFilterInput } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { asCount, asShare, type Translate } from '../common/format';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_ADOPTION } from './queries';
import { run } from '../common/run';

const searchOf = (row: ClickstreamFeatureAdoptionRow) => row.key;

const columns = (t: Translate): Array<DuncitColumn<ClickstreamFeatureAdoptionRow>> => [
  { field: 'key', headerName: t('analytics.clickstream.adoption.feature'), type: 'text', flex: 1, minWidth: 180 },
  { field: 'users', headerName: t('analytics.clickstream.col.users'), type: 'number', width: 120, cellRenderer: (row) => asCount(row.users) },
  { field: 'adoption', headerName: t('analytics.clickstream.adoption.share'), type: 'number', width: 130, cellRenderer: (row) => asShare(row.adoption) },
  {
    field: 'underutilized',
    headerName: t('analytics.clickstream.adoption.underused'),
    type: 'boolean',
    width: 150,
    cellRenderer: (row) => (row.underutilized ? <Chip size="small" color="warning" label={t('analytics.clickstream.adoption.underusedChip')} /> : null),
  },
];

/** The share of active people who used each feature, the underused ones flagged. */
export default function AdoptionTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_ADOPTION, { variables: { filter } });
  const adoption = data?.getClickstreamFeatureAdoption;
  const cols = useMemo(() => columns(t), [t]);
  return (
    <QueryState loading={loading && !adoption} error={error} onRetry={() => run(refetch(), 'AdoptionTab')} testId="clickstream-adoption">
      {adoption && (
        <Stack spacing={1.5} data-testid="clickstream-adoption">
          <Typography variant="body2" color="text.secondary">
            {t('analytics.clickstream.adoption.activeUsers', { vars: { count: asCount(adoption.active_users) } })}
          </Typography>
          <RowsTable tableId="clickstream-adoption" rows={adoption.features} columns={cols} getRowId={(row) => row.key} searchOf={searchOf} ariaLabel={t('analytics.clickstream.intelligence.tabAdoption')} />
        </Stack>
      )}
    </QueryState>
  );
}
