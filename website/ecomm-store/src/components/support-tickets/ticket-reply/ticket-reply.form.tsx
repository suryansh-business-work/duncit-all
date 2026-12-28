import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { parseApiError } from '@duncit/utils';

import { REPLY_TICKET } from '../../../graphql/support';
import { useStoreT } from '../../../i18n';
import { makeTicketReplySchema, type TicketReplyValues } from './ticket-reply.types';

interface TicketReplyFormProps {
  ticketId: string;
  /** A guest's key to the order the ticket is about. */
  orderKey?: string;
}

/** Write back on a ticket. What is typed stays when it could not be sent. */
export function TicketReplyForm({ ticketId, orderKey }: Readonly<TicketReplyFormProps>) {
  const { t } = useStoreT();
  const [error, setError] = useState('');
  const schema = useMemo(() => makeTicketReplySchema(t), [t]);
  const [send] = useMutation(REPLY_TICKET);
  const { control, handleSubmit, formState, reset } = useForm<TicketReplyValues>({ resolver: zodResolver(schema), defaultValues: { message: '' } });
  const submit = handleSubmit(async ({ message }) => {
    setError('');
    try {
      await send({ variables: { id: ticketId, message, access_key: orderKey } });
      reset();
    } catch (err) {
      setError(parseApiError(err, t('ecommStore.support.replyFailed')));
    }
  });
  return (
    <Stack component="form" spacing={1} onSubmit={submit} noValidate>
      <RhfTextField control={control} name="message" label={t('ecommStore.support.reply')} multiline minRows={2} required />
      <Stack aria-live="assertive">{error ? <Alert severity="error">{error}</Alert> : null}</Stack>
      <DuncitButton type="submit" variant="contained" loading={formState.isSubmitting} sx={{ alignSelf: 'flex-start' }}>
        {t('ecommStore.support.sendReply')}
      </DuncitButton>
    </Stack>
  );
}
