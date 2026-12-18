import type { ReactNode } from 'react';
import { Alert, Box, CircularProgress } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { parseApiError } from '@duncit/utils';
import { usePlanCopy } from './copy';

interface Props {
  loading: boolean;
  error: unknown;
  /** The sentence for a failure the server gave no words for. */
  failedKey: string;
  onRetry: () => void;
  testId: string;
  children: ReactNode;
}

/** A plan read's states: the failure with Try again, a spinner, or the content. */
export default function PlanState({ loading, error, failedKey, onRetry, testId, children }: Readonly<Props>) {
  const { t } = usePlanCopy();
  if (error) {
    return (
      <Alert
        severity="error"
        data-testid={`${testId}-error`}
        action={
          <DuncitButton size="small" color="inherit" onClick={onRetry}>
            {t('venuePlans.status.retry')}
          </DuncitButton>
        }
      >
        {parseApiError(error, t(failedKey))}
      </Alert>
    );
  }
  if (loading) {
    return (
      <Box role="status" sx={{ display: 'flex', justifyContent: 'center', py: 4 }} data-testid={`${testId}-loading`}>
        <CircularProgress size={24} aria-label={t('venuePlans.status.heading')} />
      </Box>
    );
  }
  return <>{children}</>;
}
