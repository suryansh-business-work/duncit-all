import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';

/** A page-filling problem the member can act on: what went wrong and a retry. */
export function NearbyProblem({ message, onRetry, testId }: Readonly<{ message: string; onRetry: () => void; testId: string }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} sx={{ p: 3, alignItems: 'center', justifyContent: 'center', height: '100%' }} data-testid={testId}>
      <Alert severity="warning" sx={{ width: '100%', maxWidth: 420 }}>
        {message}
      </Alert>
      <DuncitButton variant="contained" onClick={onRetry} data-testid={`${testId}-retry`}>
        {t('discoverNearby.retry')}
      </DuncitButton>
    </Stack>
  );
}

/** A note floating over the map (city fallback, nothing in range) — the map stays usable under it. */
export function NearbyBanner({ message, testId }: Readonly<{ message: string; testId: string }>) {
  return (
    <Alert
      severity="info"
      variant="filled"
      data-testid={testId}
      sx={(theme) => ({
        position: 'absolute',
        left: theme.spacing(1.5),
        right: theme.spacing(1.5),
        bottom: theme.spacing(1.5),
        zIndex: 3,
        boxShadow: theme.shadows[3],
      })}
    >
      {message}
    </Alert>
  );
}
