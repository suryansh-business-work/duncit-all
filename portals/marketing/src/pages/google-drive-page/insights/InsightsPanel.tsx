import { fireAndForget, logs } from '@duncit/logs';
import { useMemo, useState, type FormEvent } from 'react';
import { useLazyQuery } from '@apollo/client/react';
import { Alert, Paper, Stack, TextField, Typography } from '@mui/material';
import QueryStatsIcon from '@mui/icons-material/QueryStats';
import { DuncitButton } from '@duncit/buttons';
import { formatBytes } from '@duncit/media-picker';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { GOOGLE_DRIVE_DUPLICATES, GOOGLE_DRIVE_MEDIA_STATS, type DriveDuplicateGroup, type DriveDuplicates, type DriveKindStat, type DriveStats } from '../queries';
import { getDuplicateColumns, getKindColumns } from './insightColumns';
import StorageCard from './StorageCard';

const kindRowId = (row: DriveKindStat) => row.kind;
const groupRowId = (row: DriveDuplicateGroup) => `${row.md5_checksum}:${row.size_bytes}`;
const kindSearch = (row: DriveKindStat) => row.kind;
const groupSearch = (row: DriveDuplicateGroup) => row.files.map((file) => file.name).join(' ');

/**
 * What is in Drive: storage, and — on demand, because it walks every folder
 * and every page — files and bytes per kind and byte-identical copies, for
 * one folder tree or everything the identity can see.
 */
export default function InsightsPanel() {
  const { t } = useTranslation();
  const [folder, setFolder] = useState('');
  const [runStats, stats] = useLazyQuery<{ googleDriveMediaStats: DriveStats }>(GOOGLE_DRIVE_MEDIA_STATS, { fetchPolicy: 'network-only' });
  const [runDuplicates, duplicates] = useLazyQuery<{ googleDriveDuplicates: DriveDuplicates }>(GOOGLE_DRIVE_DUPLICATES, { fetchPolicy: 'network-only' });
  const kindColumns = useMemo(() => getKindColumns(t), [t]);
  const groupColumns = useMemo(() => getDuplicateColumns(t), [t]);
  const result = stats.data?.googleDriveMediaStats;
  const dupes = duplicates.data?.googleDriveDuplicates;
  const kindRows = useMemo(() => clientTableFetch(result?.by_kind ?? [], kindSearch, kindColumns), [result, kindColumns]);
  const groupRows = useMemo(() => clientTableFetch(dupes?.groups ?? [], groupSearch, groupColumns), [dupes, groupColumns]);
  const scanning = stats.loading || duplicates.loading;

  const scan = (event: FormEvent) => {
    event.preventDefault();
    const input = folder.trim() ? { folder: folder.trim() } : null;
    fireAndForget(runStats({ variables: { input } }), logs.portal.marketing, 'googleDrive', 'InsightsPanel');
    fireAndForget(runDuplicates({ variables: { input } }), logs.portal.marketing, 'googleDrive', 'InsightsPanel');
  };

  return (
    <Stack spacing={2} data-testid="drive-insights-panel">
      <StorageCard />
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack component="form" spacing={1.5} onSubmit={scan} aria-label={t('marketing.googleDrive.scanLabel')}>
          <Typography variant="subtitle1" component="h3">
            {t('marketing.googleDrive.scanTitle')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('marketing.googleDrive.scanHint')}
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField
              size="small"
              label={t('marketing.googleDrive.scanFolder')}
              placeholder={t('marketing.googleDrive.scanFolderPlaceholder')}
              value={folder}
              onChange={(event) => setFolder(event.target.value)}
              sx={{ flex: 1 }}
              slotProps={{ htmlInput: { 'data-testid': 'drive-scan-folder', maxLength: 500 } }}
            />
            <DuncitButton type="submit" variant="contained" startIcon={<QueryStatsIcon />} loading={scanning} data-testid="drive-scan">
              {t('marketing.googleDrive.scan')}
            </DuncitButton>
          </Stack>
        </Stack>
      </Paper>
      {stats.error && <Alert severity="error">{parseApiError(stats.error)}</Alert>}
      {result && (
        <Stack spacing={1} data-testid="drive-stats">
          <Typography variant="body1">
            {t('marketing.googleDrive.statsSummary', { vars: { files: String(result.files), size: formatBytes(result.total_bytes), folders: String(result.folders_scanned) } })}
          </Typography>
          {(result.truncated || result.incomplete) && <Alert severity="warning">{t('marketing.googleDrive.statsPartial')}</Alert>}
          <DuncitTable<DriveKindStat> ariaLabel={t('marketing.googleDrive.statsTable')} tableId="marketing-google-drive-stats" columns={kindColumns} fetchRows={kindRows} getRowId={kindRowId} emptyText={t('marketing.googleDrive.statsEmpty')} />
        </Stack>
      )}
      {duplicates.error && <Alert severity="error">{parseApiError(duplicates.error)}</Alert>}
      {dupes && (
        <Stack spacing={1} data-testid="drive-duplicates">
          <Typography variant="body1">
            {t('marketing.googleDrive.duplicatesSummary', { vars: { groups: String(dupes.total_groups), wasted: formatBytes(dupes.wasted_bytes), files: String(dupes.files_scanned) } })}
          </Typography>
          <DuncitTable<DriveDuplicateGroup> ariaLabel={t('marketing.googleDrive.duplicatesTable')} tableId="marketing-google-drive-duplicates" columns={groupColumns} fetchRows={groupRows} getRowId={groupRowId} emptyText={t('marketing.googleDrive.duplicatesEmpty')} />
        </Stack>
      )}
    </Stack>
  );
}
