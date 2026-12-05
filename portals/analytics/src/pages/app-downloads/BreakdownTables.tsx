import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import { PLATFORM_LABEL } from './labels';
import { DOWNLOAD_BREAKDOWN, type DownloadPlatform, type DownloadSlice } from './queries';

interface SliceRow {
  id: string;
  platform: string;
  source: string;
  key: string;
  value: number;
}

const SOURCE_LABEL: Partial<Record<string, string>> = {
  STORE: 'analytics.appDownloads.breakdown.sourceStore',
  OBSERVED: 'analytics.appDownloads.breakdown.sourceObserved',
};

const searchOf = (row: SliceRow) => `${row.platform} ${row.source} ${row.key}`;
const rowId = (row: SliceRow) => row.id;

function toRows(slices: readonly DownloadSlice[] | undefined, t: (key: string) => string): SliceRow[] {
  return (slices ?? []).map((slice) => ({
    id: `${slice.platform}|${slice.source}|${slice.key}`,
    platform: t(PLATFORM_LABEL[slice.platform]),
    source: t(SOURCE_LABEL[slice.source] ?? slice.source),
    key: slice.key,
    value: slice.value,
  }));
}

interface Props {
  from: string;
  to: string;
  platform: DownloadPlatform | null;
}

/** Store downloads per country, and store downloads and first opens per device — each line says which it is. */
export default function BreakdownTables({ from, to, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, error, loading } = useQuery(DOWNLOAD_BREAKDOWN, { variables: { from, to, platform }, fetchPolicy: 'cache-and-network' });
  const breakdown = data?.getPlatformDownloadBreakdown;
  const countries = useMemo(() => toRows(breakdown?.countries, t), [breakdown, t]);
  const devices = useMemo(() => toRows(breakdown?.devices, t), [breakdown, t]);
  const columns = useMemo<Array<DuncitColumn<SliceRow>>>(
    () => [
      { field: 'platform', headerName: t('analytics.appDownloads.breakdown.platform'), type: 'text', width: 120 },
      { field: 'source', headerName: t('analytics.appDownloads.breakdown.source'), type: 'text', width: 150 },
      { field: 'key', headerName: t('analytics.appDownloads.breakdown.key'), type: 'text', flex: 1, minWidth: 140 },
      { field: 'value', headerName: t('analytics.appDownloads.breakdown.value'), type: 'number', width: 130 },
    ],
    [t]
  );
  const countryFetch = useMemo(() => clientTableFetch(countries, searchOf, columns), [countries, columns]);
  const deviceFetch = useMemo(() => clientTableFetch(devices, searchOf, columns), [devices, columns]);
  const empty = t(loading ? 'analytics.appDownloads.loading' : 'analytics.appDownloads.empty');

  return (
    <Stack spacing={2} data-testid="app-downloads-breakdown">
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      <Typography variant="h6" component="h2">
        {t('analytics.appDownloads.breakdown.countries')}
      </Typography>
      <DuncitTable<SliceRow>
        tableId="analytics-app-downloads-countries"
        columns={columns}
        fetchRows={countryFetch}
        getRowId={rowId}
        defaultSort={{ field: 'value', dir: 'desc' }}
        emptyText={empty}
        ariaLabel={t('analytics.appDownloads.breakdown.countries')}
      />
      <Typography variant="h6" component="h2">
        {t('analytics.appDownloads.breakdown.devices')}
      </Typography>
      <DuncitTable<SliceRow>
        tableId="analytics-app-downloads-devices"
        columns={columns}
        fetchRows={deviceFetch}
        getRowId={rowId}
        defaultSort={{ field: 'value', dir: 'desc' }}
        emptyText={empty}
        ariaLabel={t('analytics.appDownloads.breakdown.devices')}
      />
    </Stack>
  );
}
