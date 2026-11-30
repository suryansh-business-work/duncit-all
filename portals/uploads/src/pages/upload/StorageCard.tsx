import { useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { formatBytes } from '@duncit/utils';
import { formatCount, formatPercent } from '../../lib/format';
import { UPLOADS_STORAGE, type UploadsStorageData } from './queries';

/** How full the VPS volume is, what the stored files take of it, and what is still free to upload into. */
export default function StorageCard() {
  const { t, locale } = useTranslation();
  const { data, loading, error } = useQuery<UploadsStorageData>(UPLOADS_STORAGE, { fetchPolicy: 'cache-and-network' });
  const disk = data?.uploadsDashboard.disk;
  const vps = data?.uploadsDashboard.by_store.find((bucket) => bucket.key === 'VPS');
  const used = disk ? disk.total_bytes - disk.free_bytes : 0;
  const available = disk ? Math.max(0, disk.free_bytes - disk.reserve_bytes) : 0;

  return (
    <SectionCard title={t('uploads.upload.storageTitle')}>
      {error && !disk ? <Alert severity="error">{t('uploads.common.loadFailed')}</Alert> : null}
      {loading && !disk ? <Skeleton variant="rounded" height={72} /> : null}
      {disk ? (
        <Stack spacing={1} data-testid="uploads-storage">
          <LinearProgress
            variant="determinate"
            value={disk.total_bytes > 0 ? Math.min(100, (used / disk.total_bytes) * 100) : 0}
            aria-label={t('uploads.upload.storageTitle')}
          />
          <Typography variant="body2">
            {t('uploads.upload.storageUsed', {
              vars: { used: formatBytes(used), total: formatBytes(disk.total_bytes), percent: formatPercent(used, disk.total_bytes, locale) },
            })}
          </Typography>
          <Typography variant="body2">
            {t('uploads.upload.storageFiles', { vars: { files: formatCount(vps?.files ?? 0, locale), size: formatBytes(vps?.bytes ?? 0) } })}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('uploads.upload.storageAvailable', { vars: { available: formatBytes(available), reserve: formatBytes(disk.reserve_bytes) } })}
          </Typography>
        </Stack>
      ) : null}
    </SectionCard>
  );
}
