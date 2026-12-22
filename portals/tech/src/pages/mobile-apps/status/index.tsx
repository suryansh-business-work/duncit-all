import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Card, CardContent, IconButton, Skeleton, Stack, Tooltip, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { clientTableFetch, DuncitTable } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import StoreChecklistDialog from '../checklist/StoreChecklistDialog';
import { STORE_STATUS_TABLE, type StoreStatusRow } from './queries';
import { makeStatusColumns } from './statusColumns';

const getRowId = (row: StoreStatusRow) => `${row.app}:${row.platform}`;
const searchOf = (row: StoreStatusRow) => `${row.app_name} ${row.version} ${row.live_version}`;

/**
 * Status: every application on Android and iOS in one table — version, what the
 * store says, when it was last sent, and what the pre-flight check would stop a
 * release on. Read from Google Play and App Store Connect; Refresh reads them again.
 */
export default function StoreStatusPage() {
  const { t } = useTranslation();
  const [checking, setChecking] = useState<StoreStatusRow | null>(null);
  const { data, loading, error, refetch } = useQuery(STORE_STATUS_TABLE, { fetchPolicy: 'cache-and-network' });
  const rows = data?.storeStatusTable;
  const columns = useMemo(() => makeStatusColumns(t, setChecking), [t]);
  const fetchRows = useMemo(() => clientTableFetch(rows ?? [], searchOf, columns), [rows, columns]);
  const readAt = rows?.[0]?.fetched_at;
  const refreshLabel = t('techMobile.statusRefresh');

  return (
    <Box data-testid="mobile-apps-status">
      <PageHeader
        title={t('techMobile.statusTitle')}
        subtitle={t('techMobile.statusSubtitle')}
        sx={{ mb: 2 }}
        actions={
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {readAt && <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('techMobile.statusReadAt', { vars: { at: formatDateTime(readAt) } })}</Typography>}
            <Tooltip title={refreshLabel}>
              <span>
                <IconButton onClick={() => refetch({ refresh: true })} disabled={loading} aria-label={refreshLabel}>
                  <RefreshIcon />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        }
      />
      <Card>
        <CardContent>
          {error && <Alert severity="error">{parseApiError(error)}</Alert>}
          {!rows && !error && <Skeleton height={320} data-testid="status-loading" />}
          {rows && (
            <DuncitTable<StoreStatusRow>
              key={readAt}
              tableId="tech-mobile-status"
              columns={columns}
              fetchRows={fetchRows}
              getRowId={getRowId}
              emptyText={t('techMobile.statusEmpty')}
              searchPlaceholder={t('techMobile.statusSearch')}
              ariaLabel={t('techMobile.statusTableLabel')}
            />
          )}
        </CardContent>
      </Card>
      {checking && <StoreChecklistDialog app={checking.app} appName={checking.app_name} platform={checking.platform} onClose={() => setChecking(null)} />}
    </Box>
  );
}
