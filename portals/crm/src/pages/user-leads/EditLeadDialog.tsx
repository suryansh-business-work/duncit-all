import { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { WA_UPDATE_USER_LEAD } from '../tools/whatsapp/whatsappQueries';
import type { LeadIdentity } from './waLeads.gql';
import { useTranslation } from '@duncit/shell';

interface Props {
  lead: LeadIdentity | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Edit a single user lead (name + phone). Phone is re-validated server-side. */
export default function EditLeadDialog({ lead, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [update, { loading, error, reset }] = useMutation(WA_UPDATE_USER_LEAD);

  useEffect(() => {
    if (lead) {
      setPhone(lead.phone);
      setName(lead.name ?? '');
      reset();
    }
  }, [lead, reset]);

  const submit = async () => {
    if (!lead || !phone.replace(/[^\d]/g, '')) {
      return;
    }
    await update({ variables: { id: lead.id, input: { name, phone } } });
    onSaved();
    onClose();
  };

  return (
    <Dialog open={!!lead} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t('crm.userLeads.editUserLead')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <TextField
            label={t('crm.userLeads.phoneWithCountryCode')}
            size="small"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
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
        <DuncitButton variant="contained" onClick={() => fireAndForget(submit(), logs.portal.crm, 'user-leads', 'edit')} disabled={loading || !phone.trim()}>
          {loading ? t('shell.common.saving') : t('shell.common.save')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
