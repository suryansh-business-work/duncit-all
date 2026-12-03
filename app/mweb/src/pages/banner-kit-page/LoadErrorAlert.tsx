import { Alert } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  message: string;
  /** Re-reads what failed; its own failure lands back on this alert. */
  onRetry: () => Promise<unknown>;
  testId: string;
}

/** A read that failed, in the server's words, with Try again — native's LoadErrorNotice on mWeb. */
export default function LoadErrorAlert({ message, onRetry, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  const retry = () => {
    onRetry().catch((error: unknown) => logs.mWeb.warn('LoadErrorAlert', 'retry', { error, testId }));
  };
  return (
    <Alert
      severity="error"
      data-testid={testId}
      action={
        <DuncitButton color="inherit" size="small" onClick={retry} data-testid={`${testId}-retry`}>
          {t('shell.common.retry')}
        </DuncitButton>
      }
    >
      {message}
    </Alert>
  );
}
