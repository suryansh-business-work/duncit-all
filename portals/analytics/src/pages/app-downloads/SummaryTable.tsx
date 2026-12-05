import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import { PERIOD_LABEL } from './labels';
import { DOWNLOAD_SUMMARY, type DownloadPeriod, type DownloadPlatform } from './queries';
import { figureColumns, rowIdOf, rowSearchOf, toRow, type DownloadRow } from './rows';

/**
 * Today, yesterday, the last 7, 30 and 90 days and lifetime, each with the
 * stores' official figures (or why there are none yet) beside what Duncit saw.
 */
export default function SummaryTable({ platform }: Readonly<{ platform: DownloadPlatform | null }>) {
  const { t } = useTranslation();
  const { data, error, loading } = useQuery(DOWNLOAD_SUMMARY, { variables: { platform }, fetchPolicy: 'cache-and-network' });
  const summary = data?.getDownloadSummary;
  const rows = useMemo(() => {
    const periods: DownloadPeriod[] = summary ? [...summary.periods, summary.lifetime] : [];
    return periods.map((period) =>
      toRow(
        {
          id: period.key,
          label: t(PERIOD_LABEL[period.key] ?? period.key),
          from: period.from,
          to: period.to,
          stores: period.stores,
          observed: period.observed,
          storeTotal: period.store_total,
        },
        t
      )
    );
  }, [summary, t]);
  const columns = useMemo<Array<DuncitColumn<DownloadRow>>>(
    () => [
      { field: 'label', headerName: t('analytics.appDownloads.col.period'), type: 'text', width: 150, sortable: false },
      ...figureColumns(platform, t, true),
    ],
    [platform, t]
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, rowSearchOf, columns), [rows, columns]);

  return (
    <Stack spacing={1} data-testid="app-downloads-summary">
      <Typography variant="h6" component="h2">
        {t('analytics.appDownloads.summary.title')}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('analytics.appDownloads.summary.note', { vars: { zone: summary?.zone ?? '' } })}
      </Typography>
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      <DuncitTable<DownloadRow>
        tableId="analytics-app-downloads-summary"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={rowIdOf}
        emptyText={t(loading ? 'analytics.appDownloads.loading' : 'analytics.appDownloads.empty')}
        ariaLabel={t('analytics.appDownloads.summary.title')}
      />
    </Stack>
  );
}
