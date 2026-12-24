import { Alert } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';
import { isRetryable, type AskFailure } from './askLogic';

type Translate = ReturnType<typeof useTranslation>['t'];

/** What a refused question means, in words. A limit says the server's own words, which name the limit met. */
function failureText(failure: AskFailure, t: Translate): string {
  switch (failure.kind) {
    case 'rate':
      return t('learning.ask.errRate', { vars: { minutes: failure.minutes } });
    case 'limit':
      return failure.message || t('learning.ask.errLimit');
    case 'unavailable':
      return t('learning.ask.errUnavailable');
    case 'access':
      return t('learning.ask.errAccess');
    case 'invalid':
      return t('learning.ask.errInvalid');
    default:
      return t('learning.ask.errGeneric');
  }
}

/** A question that could not be answered, said plainly; only a failure that can pass on its own offers "Try again". */
export default function AskFailureAlert({ failure, onRetry }: Readonly<{ failure: AskFailure; onRetry: () => void }>) {
  const { t } = useTranslation();
  return (
    <Alert
      severity="error"
      action={
        isRetryable(failure) ? (
          <DuncitButton size="small" color="inherit" onClick={onRetry}>
            {t('learning.ask.retry')}
          </DuncitButton>
        ) : undefined
      }
    >
      {failureText(failure, t)}
    </Alert>
  );
}
