import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogContentText, DialogTitle, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { notifySuccess } from '@duncit/dialogs';
import { parseApiError, venueKitchenRoleLabel, type VenueKitchenLogin } from '@duncit/utils';
import { SET_VENUE_KITCHEN_LOGIN } from '../documents';
import { KitchenLoginForm, type KitchenLoginValues } from './kitchen-login';

interface Props {
  venueId: string;
  /** The role whose login is being set; null keeps the dialog closed. */
  login: VenueKitchenLogin | null;
  onClose: () => void;
  /** The server's copy of the login just saved. */
  onSaved: (login: VenueKitchenLogin) => void;
}

const TITLE_ID = 'kitchen-login-dialog-title';

/**
 * Set or change one role's screen login. Saving signs out every screen of the
 * role on the server, which the dialog says before the owner saves.
 */
export default function KitchenLoginDialog({ venueId, login, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [apiError, setApiError] = useState<string | null>(null);
  const [save, saving] = useMutation(SET_VENUE_KITCHEN_LOGIN);
  const role = login ? venueKitchenRoleLabel(t, login.role) : '';

  const close = () => {
    setApiError(null);
    onClose();
  };

  const submit = async (values: KitchenLoginValues) => {
    if (!login) return;
    setApiError(null);
    try {
      const res = await save({
        variables: { input: { venue_id: venueId, role: login.role, email: values.email, password: values.new_password } },
      });
      const saved = res.data?.setVenueKitchenLogin;
      if (!saved) return;
      notifySuccess(t('venueFoodOwner.kitchen.saved', { vars: { role } }));
      onSaved(saved);
      close();
    } catch (error) {
      setApiError(parseApiError(error));
    }
  };

  return (
    <Dialog
      open={login !== null}
      onClose={saving.loading ? undefined : close}
      fullWidth
      maxWidth="sm"
      aria-labelledby={TITLE_ID}
    >
      <DialogTitle id={TITLE_ID}>{t('venueFoodOwner.kitchen.dialogTitle', { vars: { role } })}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <DialogContentText>{t('venueFoodOwner.kitchen.dialogIntro', { vars: { role } })}</DialogContentText>
          {login && (
            <KitchenLoginForm
              key={login.role}
              email={login.email}
              busy={saving.loading}
              apiError={apiError}
              onSubmit={submit}
              onCancel={close}
            />
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
