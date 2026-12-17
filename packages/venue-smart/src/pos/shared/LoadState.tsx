import type { ReactNode } from 'react';
import { Alert } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useVenueSmartCopy } from './copy';
import { isFeatureDisabled, posErrorMessage } from './errors';
import Busy from '../../common/Busy';
import SwitchedOff from '../../common/SwitchedOff';

interface Props {
  /** Nothing to show yet: the first answer is still on its way. */
  loading: boolean;
  /** The read failed (and there is nothing older to show). */
  error: unknown;
  onRetry: () => void;
  testId: string;
  children: ReactNode;
}

/**
 * A Venue Smart read's states in one place: a spinner, the switched-off notice
 * when the server says FEATURE_DISABLED, the failure with Try again, or the
 * content once it is in.
 */
export default function LoadState({ loading, error, onRetry, testId, children }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  if (error) {
    if (isFeatureDisabled(error)) return <SwitchedOff testId={testId} />;
    return (
      <Alert
        severity="error"
        data-testid={`${testId}-error`}
        action={
          <DuncitButton size="small" color="inherit" onClick={onRetry}>
            {t('venueSmartWebPos.common.retry')}
          </DuncitButton>
        }
      >
        {posErrorMessage(t, error)}
      </Alert>
    );
  }
  if (loading) {
    return <Busy testId={testId} />;
  }
  return <>{children}</>;
}
