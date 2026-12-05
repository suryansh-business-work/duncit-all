import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import { DOWNLOAD_DAYS, type DownloadPlatform } from './queries';
import { figureColumns, rowIdOf, rowSearchOf, toRow, type DownloadRow } from './rows';

/** The most days one range can hold (a year), read in one page so the table's CSV export has them all. */
const PAGE_SIZE = 100;

interface Props {
  from: string;
  to: string;
  platform: DownloadPlatform | null;
}

/**
 * Day by day over the dashboard's range, newest first — the table's own
 * toolbar downloads it as CSV. Ranges up to 100 days are read whole; longer
 * ones show the newest 100 days and say so.
 */
export default function DailyTable({ from, to, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, error, loading } = useQuery(DOWNLOAD_DAYS, {
    variables: { from, to, platform, page: 1, page_size: PAGE_SIZE },
    fetchPolicy: 'cache-and-network',
  });
  const page = data?.getAppDownloads;
  const rows = useMemo(
    () => (page?.rows ?? []).map((day) => toRow({ id: day.day, label: day.day, from: day.day, to: day.day, stores: day.stores, observed: day.observed }, t)),
    [page, t]
  );
  const columns = useMemo<Array<DuncitColumn<DownloadRow>>>(
    () => [{ field: 'label', headerName: t('analytics.appDownloads.col.day'), type: 'text', width: 130 }, ...figureColumns(platform, t, false)],
    [platform, t]
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, rowSearchOf, columns), [rows, columns]);

  return (
    <Stack spacing={1} data-testid="app-downloads-daily">
      <Typography variant="h6" component="h2">
        {t('analytics.appDownloads.daily.title')}
      </Typography>
      {page && page.total > PAGE_SIZE && (
        <Alert severity="info">{t('analytics.appDownloads.daily.truncated', { vars: { shown: PAGE_SIZE, total: page.total } })}</Alert>
      )}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      <DuncitTable<DownloadRow>
        tableId="analytics-app-downloads-daily"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={rowIdOf}
        defaultSort={{ field: 'label', dir: 'desc' }}
        searchPlaceholder={t('analytics.appDownloads.daily.search')}
        emptyText={t(loading ? 'analytics.appDownloads.loading' : 'analytics.appDownloads.empty')}
        ariaLabel={t('analytics.appDownloads.daily.title')}
      />
    </Stack>
  );
}
