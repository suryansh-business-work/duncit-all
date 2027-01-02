import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Divider, Snackbar, Stack, Typography } from '@mui/material';
import LockResetIcon from '@mui/icons-material/LockReset';
import { DuncitButton } from '@duncit/buttons';
import { useHeldValue } from '@duncit/ui';
import IconDisc from './IconDisc';
import ChangePasswordDialog from './ChangePasswordDialog';
import DeletionRequestPanel from './DeletionRequestPanel';
import { MY_CONNECTED_ACCOUNTS, type ConnectedAccounts } from './connected-queries';
import AddContactPrompt from '../../components/AddContactPrompt';
import { useUserInfo } from '../../user-info/useUserInfo';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * Account security: the account password, plus the de-emphasised deletion
 * corner at the bottom of Profile → Settings.
 *
 * An account that signed up with Google has NO password, so this section offers
 * to CREATE one rather than change one it never had — and the flow behind it
 * never asks for a current password there is none of. `has_password` is what
 * decides, straight off the server, because the hash is select:false and only
 * the server can see it. Either way the confirming code is emailed, so an
 * account with no address is offered the add step instead. Native twin.
 */
export default function SecuritySection() {
  const { t } = useTranslation();
  const [changeOpen, setChangeOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const shownToast = useHeldValue(toast);
  const { data, loading, refetch } = useQuery<{ myConnectedAccounts: ConnectedAccounts }>(
    MY_CONNECTED_ACCOUNTS
  );

  const { me } = useUserInfo();
  const needsEmail = Boolean(me) && !me?.email;

  const hasPassword = data?.myConnectedAccounts?.has_password ?? true;
  const action = hasPassword
    ? t('mweb.account.changePassword')
    : t('mweb.account.createPassword');
  const ownHint = hasPassword
    ? t('mweb.account.changePasswordHint')
    : t('mweb.account.createPasswordHint');
  const hint = needsEmail ? t('mweb.account.passwordNeedsEmail') : ownHint;

  const handleChanged = () => {
    setToast(hasPassword ? t('mweb.account.passwordUpdated') : t('mweb.account.passwordCreated'));
    refetch().catch(() => undefined);
  };

  return (
    <Card data-testid="security-section">
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
        <Stack spacing={2}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{
              alignItems: { sm: 'center' },
              justifyContent: 'space-between',
            }}
          >
            <Stack direction="row" spacing={2} sx={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
              <IconDisc>
                <LockResetIcon />
              </IconDisc>
              <Stack sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 15, fontWeight: 500 }}>
                  {t('mweb.account.password')}
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {hint}
                </Typography>
              </Stack>
            </Stack>
            {needsEmail ? (
              <AddContactPrompt channel="EMAIL" testId="security-add-email" label={t('mweb.profile.addEmail')} />
            ) : (
              <DuncitButton
                color="inherit"
                disabled={loading}
                onClick={() => setChangeOpen(true)}
                data-testid="open-change-password"
                sx={{ bgcolor: 'action.hover', minHeight: 40, flexShrink: 0 }}
              >
                {action}
              </DuncitButton>
            )}
          </Stack>

          <Divider />

          <DeletionRequestPanel onToast={setToast} />
        </Stack>
      </CardContent>

      <ChangePasswordDialog
        open={changeOpen}
        hasPassword={hasPassword}
        onClose={() => setChangeOpen(false)}
        onChanged={handleChanged}
      />

      <Snackbar
        open={!!toast}
        autoHideDuration={3000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert data-testid="security-toast" severity="success" variant="filled" onClose={() => setToast(null)}>
          {shownToast}
        </Alert>
      </Snackbar>
    </Card>
  );
}
