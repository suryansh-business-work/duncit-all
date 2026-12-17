import { Alert, AlertTitle } from '@mui/material';
import { useFloorCopy } from './copy';

/**
 * The calm notice a switched-off Venue Smart feature shows, in the words the
 * Venue Studio app uses, whether the flag list said so or the server answered
 * FEATURE_DISABLED. Never an error, never a crash.
 */
export default function SwitchedOff({ testId }: Readonly<{ testId: string }>) {
  const { t } = useFloorCopy();
  return (
    <Alert severity="info" data-testid={`${testId}-off`}>
      <AlertTitle>{t('venueSmart.off.title')}</AlertTitle>
      {t('venueSmart.off.body')}
    </Alert>
  );
}
