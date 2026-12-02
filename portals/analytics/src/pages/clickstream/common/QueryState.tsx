import type { ReactNode } from 'react';
import { Alert, AlertTitle, Button, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { errorCode } from './format';

interface Props {
  loading: boolean;
  error?: unknown;
  /** Nothing to show once loaded. */
  empty?: boolean;
  emptyText?: string;
  onRetry?: () => void;
  testId: string;
  children?: ReactNode;
}

/**
 * Every Clickstream read's four states. A read whose switch is off
 * (FEATURE_DISABLED) says so as information, not as a failure, and a read the
 * person may not make (FORBIDDEN) says that instead of a bare error.
 */
export default function QueryState({ loading, error, empty, emptyText, onRetry, testId, children }: Readonly<Props>) {
  const { t } = useTranslation();
  if (error) {
    const code = errorCode(error);
    if (code === 'FEATURE_DISABLED') {
      return (
        <Alert severity="info" data-testid={`${testId}-disabled`}>
          <AlertTitle>{t('analytics.clickstream.state.disabledTitle')}</AlertTitle>
          {parseApiError(error)}
        </Alert>
      );
    }
    if (code === 'FORBIDDEN') {
      return (
        <Alert severity="warning" data-testid={`${testId}-forbidden`}>
          <AlertTitle>{t('analytics.clickstream.state.forbiddenTitle')}</AlertTitle>
          {parseApiError(error)}
        </Alert>
      );
    }
    return (
      <Alert
        severity="error"
        data-testid={`${testId}-error`}
        action={
          onRetry ? (
            <Button color="inherit" size="small" onClick={onRetry}>
              {t('analytics.clickstream.state.retry')}
            </Button>
          ) : undefined
        }
      >
        {parseApiError(error)}
      </Alert>
    );
  }
  if (loading) return <Loader variant="page" />;
  if (empty) {
    return (
      <Typography variant="body2" color="text.secondary" data-testid={`${testId}-empty`}>
        {emptyText ?? t('analytics.clickstream.state.empty')}
      </Typography>
    );
  }
  return <>{children}</>;
}
