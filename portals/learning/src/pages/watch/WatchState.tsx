import { Link as RouterLink } from 'react-router';
import { Alert, Button, Skeleton, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { WatchProblem } from './useWatchVideo';

/** What the watch page says while there is no video to show: loading, refused, not found or failed. */
export default function WatchState({ status, retry }: Readonly<{ status: WatchProblem; retry: () => void }>) {
  const { t } = useTranslation();
  if (status === 'loading') {
    return (
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} role="status" aria-label={t('learning.watch.loading')}>
        <Skeleton variant="rounded" sx={{ flex: 2, aspectRatio: '16 / 9', height: 'auto' }} />
        <Skeleton variant="rounded" sx={{ flex: 1, minHeight: (theme) => theme.spacing(30) }} />
      </Stack>
    );
  }
  if (status === 'error') {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={retry}>
            {t('mweb.tutorials.retry')}
          </Button>
        }
      >
        {t('mweb.tutorials.loadFailed')}
      </Alert>
    );
  }
  return (
    <Alert
      severity="info"
      action={
        <Button color="inherit" size="small" component={RouterLink} to="/">
          {t('learning.portal.back')}
        </Button>
      }
    >
      {status === 'forbidden' ? t('learning.portal.noAccess') : t('learning.watch.missing')}
    </Alert>
  );
}
