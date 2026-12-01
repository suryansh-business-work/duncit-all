import { Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';

interface Props {
  /** The account to log out, in words; null while the dialog is closed. */
  account: string | null;
  busy: boolean;
  onClose: () => void;
  onLogout: (addNext: boolean) => void;
}

/** Asks before a number is unlinked, and offers to link another one in its place right away. */
export default function LogoutDialog({ account, busy, onClose, onLogout }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Dialog open={account !== null} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="wa-logout-title" aria-describedby="wa-logout-body">
      <DialogTitle id="wa-logout-title">{t('crmWaGen.accounts.logoutTitle', { vars: { account: account ?? '' } })}</DialogTitle>
      <DialogContent>
        <DialogContentText id="wa-logout-body">{t('crmWaGen.accounts.logoutBody')}</DialogContentText>
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
        <DuncitButton onClick={onClose} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton variant="outlined" color="error" disabled={busy} onClick={() => onLogout(true)}>
          {t('crmWaGen.accounts.logoutAndAdd')}
        </DuncitButton>
        <DuncitButton variant="contained" color="error" loading={busy} disabled={busy} onClick={() => onLogout(false)}>
          {t('crmWaGen.accounts.logout')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
