import type { ReactNode } from 'react';
import { Alert } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import Busy from './Busy';
import { useFloorCopy } from './copy';
import { isFeatureOff, smartErrorMessage } from './errors';
import SwitchedOff from './SwitchedOff';

interface Props {
  /** Nothing to show yet: the first answer is still on its way. */
  loading: boolean;
  /** The read failed (and there is nothing older to show). */
  error: unknown;
  /** The page's own sentence for a failed read, when the server sent none. */
  failedKey: string;
  onRetry: () => void;
  testId: string;
  children: ReactNode;
}

/**
 * A Venue Smart read's states in one place: the switched-off notice when the
 * server says FEATURE_DISABLED, the failure with Try again, a spinner, or the
 * content once it is in.
 */
export default function LoadState({ loading, error, failedKey, onRetry, testId, children }: Readonly<Props>) {
  const { t } = useFloorCopy();
  if (error) {
    if (isFeatureOff(error)) return <SwitchedOff testId={testId} />;
    return (
      <Alert
        severity="error"
        data-testid={`${testId}-error`}
        action={
          <DuncitButton size="small" color="inherit" onClick={onRetry} data-testid={`${testId}-retry`}>
            {t('venueSmartFloor.retry')}
          </DuncitButton>
        }
      >
        {smartErrorMessage(t, error, failedKey)}
      </Alert>
    );
  }
  if (loading) return <Busy testId={testId} />;
  return <>{children}</>;
}
