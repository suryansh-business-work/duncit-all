import { useId, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { isPushed } from '../../labels';
import { ATTACH_TELEPHONY_NUMBER, TELEPHONY_APPS, TELEPHONY_NUMBERS, type AppRow } from '../../queries';
import AttachNumberForm from './attach-number.form';
import type { AttachValues } from './attach-number.types';

interface Props {
  number: string;
  apps: AppRow[];
  onClose: () => void;
}

/** The confirm step of Attach: calls to the number are answered by the picked application from then on. */
export default function AttachNumberDialog({ number, apps, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const [serverError, setServerError] = useState('');
  const [attach, attachState] = useMutation(ATTACH_TELEPHONY_NUMBER, { refetchQueries: [TELEPHONY_NUMBERS, TELEPHONY_APPS] });
  const options = apps.filter(isPushed).map((app) => ({ value: app.id, label: t('tech.environment.vobiz.numbers.appOption', { vars: { label: app.label, name: app.name } }) }));

  const submit = async ({ app_id }: AttachValues) => {
    setServerError('');
    try {
      await attach({ variables: { number, app_id, confirm: true } });
      notifySuccess(t('tech.environment.vobiz.numbers.attached', { vars: { number } }));
      onClose();
    } catch (error) {
      setServerError(parseApiError(error));
    }
  };

  return (
    <Dialog open onClose={onClose} aria-labelledby={titleId} fullWidth maxWidth="xs">
      <DialogTitle id={titleId}>{t('tech.environment.vobiz.numbers.attachTitle', { vars: { number } })}</DialogTitle>
      <DialogContent>
        <AttachNumberForm number={number} options={options} saving={attachState.loading} serverError={serverError} onCancel={onClose} onSubmit={submit} />
      </DialogContent>
    </Dialog>
  );
}
