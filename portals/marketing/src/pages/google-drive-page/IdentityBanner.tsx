import { Alert, Link } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { DriveStatus } from './queries';

interface Props {
  status: DriveStatus | null;
  error?: unknown;
  onOpenAccounts: () => void;
}

/**
 * Who Drive is read as, because that decides what is visible: a connected
 * Google account sees everything it can open; the service account sees only
 * what is shared with its own address.
 */
export default function IdentityBanner({ status, error, onOpenAccounts }: Readonly<Props>) {
  const { t } = useTranslation();
  if (error) {
    return (
      <Alert severity="error" data-testid="drive-status-error">
        {parseApiError(error)}
      </Alert>
    );
  }
  if (!status) return null;
  const accounts = (
    <Link component="button" type="button" onClick={onOpenAccounts} sx={{ verticalAlign: 'baseline' }} data-testid="drive-open-accounts">
      {t('marketing.googleDrive.openAccounts')}
    </Link>
  );
  if (!status.configured) {
    return (
      <Alert severity="warning" data-testid="drive-identity-none">
        {t('marketing.googleDrive.identityNone')} {accounts}
      </Alert>
    );
  }
  if (status.source === 'OAUTH') {
    return (
      <Alert severity="success" data-testid="drive-identity-oauth">
        {t('marketing.googleDrive.identityOauth', { vars: { email: status.account_email } })}
      </Alert>
    );
  }
  return (
    <Alert severity="info" data-testid="drive-identity-sa">
      {t('marketing.googleDrive.identityServiceAccount', { vars: { email: status.service_account_email } })} {accounts}
    </Alert>
  );
}
