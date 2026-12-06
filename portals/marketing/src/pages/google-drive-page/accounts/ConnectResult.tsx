import { useSearchParams } from 'react-router';
import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

/**
 * What Google's consent screen came back with: the account connected, or
 * Google's (or Duncit's) reason it was not. Closing it clears the address, so
 * a reload does not say it again.
 */
export default function ConnectResult() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const connected = params.get('connected');
  const error = params.get('error');
  const dismiss = () =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('connected');
        next.delete('error');
        return next;
      },
      { replace: true },
    );
  if (connected) {
    return (
      <Alert severity="success" onClose={dismiss} data-testid="drive-connect-ok">
        {t('marketing.googleDrive.connectedNow', { vars: { email: connected } })}
      </Alert>
    );
  }
  if (!error) return null;
  return (
    <Alert severity="error" onClose={dismiss} data-testid="drive-connect-error">
      {t('marketing.googleDrive.connectFailed', { vars: { reason: error } })}
    </Alert>
  );
}
