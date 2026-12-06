import { useQuery } from '@apollo/client/react';
import { Alert, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { formatBytes } from '@duncit/media-picker';
import { InfoRow, Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { GOOGLE_DRIVE_STORAGE, type DriveStorage } from '../queries';

/** How full the identity's Drive is, as Google reports it. A service account owns no storage of its own (limit 0). */
export default function StorageCard() {
  const { t } = useTranslation();
  const query = useQuery<{ googleDriveStorage: DriveStorage }>(GOOGLE_DRIVE_STORAGE, { fetchPolicy: 'cache-and-network' });
  const storage = query.data?.googleDriveStorage;
  const percent = storage && storage.limit_bytes > 0 ? Math.min(100, (storage.usage_bytes / storage.limit_bytes) * 100) : null;

  return (
    <Paper variant="outlined" sx={{ p: 2 }} data-testid="drive-storage">
      <Stack spacing={1}>
        <Typography variant="subtitle1" component="h3">
          {t('marketing.googleDrive.storageTitle')}
        </Typography>
        {query.error && <Alert severity="error">{parseApiError(query.error)}</Alert>}
        {!storage && !query.error && <Loader />}
        {storage && (
          <>
            <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>
              {storage.display_name ? t('marketing.googleDrive.storageWho', { vars: { name: storage.display_name, email: storage.email } }) : storage.email}
            </Typography>
            {percent === null ? (
              <Typography variant="body2">{t('marketing.googleDrive.storageUnlimited', { vars: { used: formatBytes(storage.usage_bytes) } })}</Typography>
            ) : (
              <>
                <LinearProgress variant="determinate" value={percent} color={percent >= 90 ? 'error' : 'primary'} aria-label={t('marketing.googleDrive.storageUsed')} />
                <Typography variant="body2">
                  {t('marketing.googleDrive.storageOf', { vars: { used: formatBytes(storage.usage_bytes), limit: formatBytes(storage.limit_bytes) } })}
                </Typography>
              </>
            )}
            <InfoRow label={t('marketing.googleDrive.storageDrive')} value={formatBytes(storage.drive_bytes)} />
            <InfoRow label={t('marketing.googleDrive.storageTrash')} value={formatBytes(storage.trash_bytes)} />
          </>
        )}
      </Stack>
    </Paper>
  );
}
