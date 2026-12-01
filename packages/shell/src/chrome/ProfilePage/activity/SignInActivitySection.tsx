import { Stack, Typography } from '@mui/material';
import GoogleIcon from '@mui/icons-material/Google';
import { useDateFormat } from '@duncit/app-settings';
import { lastSignInVia } from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';
import { ProfileSection } from '../ProfileSection';
import type { ConnectedAccounts } from '../queries';

/**
 * The last sign-in and the Gmail that also opens this account.
 *
 * Google is read-only here on purpose: the consoles sign in with a password or
 * an emailed code, never with Google, so linking is done from mWeb or the app.
 */
export function SignInActivitySection({ accounts }: Readonly<{ accounts: ConnectedAccounts }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const via = lastSignInVia(t, accounts.last_login_provider);

  return (
    <ProfileSection testId="profile-sign-in-activity" title={t('shell.profile.security.activityTitle')}>
      <Stack spacing={1}>
        <Typography variant="body2" data-testid="profile-last-sign-in">
          {accounts.last_login_at
            ? t('shell.profile.security.lastSignIn', { vars: { when: formatDateTime(accounts.last_login_at) } })
            : t('shell.profile.security.noSignIn')}
          {accounts.last_login_at && via ? ` · ${via}` : ''}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
          <GoogleIcon fontSize="small" sx={{ color: 'text.secondary' }} />
          <Typography variant="body2" noWrap data-testid="profile-google-link">
            {accounts.google
              ? t('shell.profile.security.googleLinked', { vars: { email: accounts.google.google_email } })
              : t('shell.profile.security.googleNotLinked')}
          </Typography>
        </Stack>
      </Stack>
    </ProfileSection>
  );
}
