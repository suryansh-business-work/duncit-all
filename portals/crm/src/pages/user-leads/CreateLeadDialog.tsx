import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { WA_CREATE_USER_LEAD } from '../tools/whatsapp/whatsappQueries';
import { useTranslation } from '@duncit/shell';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

/** Manually add a single user lead (phone + name) — dedupes by phone server-side. */
export default function CreateLeadDialog({ open, onClose, onCreated }: Readonly<Props>) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [create, { loading, error }] = useMutation(WA_CREATE_USER_LEAD);

  const submit = async () => {
    if (!phone.replace(/[^\d]/g, '')) return;
    await create({ variables: { input: { phone, name: name || undefined } } });
    setPhone('');
    setName('');
    onCreated();
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t('crm.userLeads.newUserLead')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <TextField
            label={t('crm.userLeads.phoneWithCountryCode')}
            size="small"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="9198XXXXXXXX"
            error={!!error}
            helperText={error?.message}
            fullWidth
            // eslint-disable-next-line jsx-a11y/no-autofocus -- focus moves into the dialog the user just opened (WCAG 2.4.3)
            autoFocus
          />
          <TextField
            label={t('shell.common.name')}
            size="small"
            value={name}
            onChange={(e) => setName(e.target.value)}
            fullWidth
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={loading}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton variant="contained" onClick={() => fireAndForget(submit(), logs.portal.crm, 'user-leads', 'create')} disabled={loading || !phone.trim()}>
          {loading ? t('shell.common.saving') : t('crmWaLeads.toolbar.create')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
