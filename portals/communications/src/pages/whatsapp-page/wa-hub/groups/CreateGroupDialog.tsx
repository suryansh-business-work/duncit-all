import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { createSchema, phonesOf, useGroupFormMessages, type CreateForm } from './group-forms';
import { WA_CREATE_GROUP } from '../queries';

interface Props {
  accountKey: string;
  onClose: () => void;
  onCreated: () => void;
}

/** A new WhatsApp group from the chosen linked number, with the people typed in it. */
export default function CreateGroupDialog({ accountKey, onClose, onCreated }: Readonly<Props>) {
  const { t } = useTranslation();
  const m = useGroupFormMessages();
  const schema = useMemo(() => createSchema(m), [m]);
  const { control, handleSubmit } = useForm<CreateForm>({ resolver: zodResolver(schema), defaultValues: { name: '', phones: '' } });
  const [create, { loading }] = useMutation(WA_CREATE_GROUP);

  const submit = handleSubmit(async ({ name, phones }) => {
    try {
      await create({ variables: { input: { account_key: accountKey, name: name.trim(), phones: phonesOf(phones) } } });
      notifySuccess(t('marketing.waHub.created'));
      onCreated();
      onClose();
    } catch (error) {
      notifyError(t('marketing.waHub.failed', { vars: { reason: parseApiError(error) } }));
    }
  });

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="wa-hub-create-title">
      <form noValidate onSubmit={submit} data-testid="wa-hub-create-form">
        <DialogTitle id="wa-hub-create-title">{t('marketing.waHub.createGroup')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <RhfTextField control={control} name="name" label={t('marketing.waHub.groupName')} required />
            <RhfTextField control={control} name="phones" label={t('marketing.waHub.phones')} hint={t('marketing.waHub.phonesHint')} multiline minRows={4} required />
          </Stack>
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onClose}>{t('marketing.waHub.close')}</DuncitButton>
          <DuncitButton type="submit" variant="contained" disabled={loading}>
            {t('marketing.waHub.create')}
          </DuncitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
