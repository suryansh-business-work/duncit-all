import { useCallback, useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { useTutorialAppOptions } from '@duncit/tutorial-form';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { APP_PAGES, type AppPageRow, type AppPagesData } from './queries';
import { useAppPageColumns } from './useAppPageColumns';

const getRowId = (row: AppPageRow) => row.app_id;

/** Website › Apps: one row per app on duncit.com/apps, whether its page is out and when it last changed. */
export default function AppsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { labelOf } = useTutorialAppOptions();
  const { data, loading, error } = useQuery<AppPagesData>(APP_PAGES, { fetchPolicy: 'cache-and-network' });
  const onOpen = useCallback((row: AppPageRow) => navigate(`/apps/${row.app_id}`), [navigate]);
  const columns = useAppPageColumns(labelOf, onOpen);
  const rows = data?.appPages;
  const fetchRows = useMemo(() => clientTableFetch(rows ?? [], (row) => `${labelOf(row.app_id)} ${row.app_id} ${row.tagline}`, columns), [rows, labelOf, columns]);

  return (
    <Stack spacing={2}>
      <PageHeader title={t('websiteApp.apps.title')} subtitle={t('websiteApp.apps.subtitle')} titleWeight={700} />
      <QueryGuard loading={loading && !rows} error={rows ? undefined : error} errorText={t('websiteApp.apps.loadFailed')}>
        {() => (
          <DuncitTable<AppPageRow>
            tableId="website-app-pages"
            columns={columns}
            fetchRows={fetchRows}
            getRowId={getRowId}
            onRowClick={onOpen}
            emptyText={t('websiteApp.apps.empty')}
            searchPlaceholder={t('websiteApp.apps.search')}
          />
        )}
      </QueryGuard>
    </Stack>
  );
}
