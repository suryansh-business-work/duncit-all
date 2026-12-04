import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamCampaignRow, ClickstreamFilterInput } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { asCount, asShare, type Translate } from '../common/format';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_ATTRIBUTION } from './queries';
import { run } from '../common/run';

const searchOf = (row: ClickstreamCampaignRow) => `${row.campaign} ${row.source}`;

const columns = (t: Translate): Array<DuncitColumn<ClickstreamCampaignRow>> => [
  { field: 'campaign', headerName: t('analytics.clickstream.attribution.campaign'), type: 'text', flex: 1, minWidth: 160 },
  { field: 'source', headerName: t('analytics.clickstream.attribution.source'), type: 'text', width: 140 },
  { field: 'sessions', headerName: t('analytics.clickstream.col.sessions'), type: 'number', width: 110, cellRenderer: (row) => asCount(row.sessions) },
  { field: 'members', headerName: t('analytics.clickstream.col.users'), type: 'number', width: 110, cellRenderer: (row) => asCount(row.members) },
  { field: 'converted', headerName: t('analytics.clickstream.attribution.converted'), type: 'number', width: 120, cellRenderer: (row) => asCount(row.converted) },
  { field: 'conversion_rate', headerName: t('analytics.clickstream.kpi.conversion'), type: 'number', width: 130, cellRenderer: (row) => asShare(row.conversion_rate) },
];

/** Which campaigns brought sessions and members, and how many of them joined a pod or paid. */
export default function AttributionTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_ATTRIBUTION, { variables: { filter } });
  const attribution = data?.getClickstreamCampaignAttribution;
  const cols = useMemo(() => columns(t), [t]);
  return (
    <QueryState loading={loading && !attribution} error={error} onRetry={() => run(refetch(), 'AttributionTab')} testId="clickstream-attribution">
      {attribution && (
        <Stack spacing={1.5} data-testid="clickstream-attribution">
          <Typography variant="body2" color="text.secondary">
            {t('analytics.clickstream.attribution.basis', { vars: { basis: attribution.basis } })}
          </Typography>
          <RowsTable tableId="clickstream-attribution" rows={attribution.campaigns} columns={cols} getRowId={(row) => `${row.campaign}|${row.source}`} searchOf={searchOf} ariaLabel={t('analytics.clickstream.intelligence.tabAttribution')} />
        </Stack>
      )}
    </QueryState>
  );
}
