import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Dialog, DialogContent, DialogTitle } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { notify } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { WARMUP_ADD_SMTP, WARMUP_SMTP_SENDERS, type WarmupSmtpSender } from '../queries';
import AddSmtpForm from './add-smtp.form';
import type { AddSmtpValues } from './add-smtp.types';

interface Props {
  open: boolean;
  onClose: () => void;
  onAdded: () => void;
}

/** "Add SMTP sender": Duncit's own sending domain joins the pool, so the pool's Gmail inboxes warm it too. */
export default function AddSmtpDialog({ open, onClose, onAdded }: Readonly<Props>) {
  const { t } = useTranslation();
  const senders = useQuery<{ emailWarmupSmtpSenders: WarmupSmtpSender[] }>(WARMUP_SMTP_SENDERS, { skip: !open, fetchPolicy: 'cache-and-network' });
  const [add, { loading }] = useMutation(WARMUP_ADD_SMTP);
  const list = senders.data?.emailWarmupSmtpSenders ?? [];

  const submit = async (values: AddSmtpValues) => {
    try {
      await add({ variables: { provider_id: values.provider_id } });
      notify(t('emailWarmup.smtp.added'), 'success');
      onAdded();
      onClose();
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="warmup-smtp-title">
      <DialogTitle id="warmup-smtp-title">{t('emailWarmup.smtp.title')}</DialogTitle>
      <DialogContent>
        <QueryGuard loading={senders.loading && !senders.data} error={senders.error}>
          {list.length === 0 ? (
            <Alert severity="info">{t('emailWarmup.smtp.none')}</Alert>
          ) : (
            <AddSmtpForm senders={list} busy={loading} onSubmit={submit} onCancel={onClose} />
          )}
        </QueryGuard>
      </DialogContent>
    </Dialog>
  );
}
