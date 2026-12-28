import { Stack } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useSchemaForm } from '../../../../components/form/useSchemaForm';
import { makeTicketReplySchema, type TicketReplyValues } from './ticket-reply.types';

interface TicketReplyFormProps {
  busy: boolean;
  /** Where the reply is emailed. */
  email: string;
  onSubmit: (message: string) => Promise<boolean>;
}

/** Answer the shopper. What is typed stays when the server refuses it. */
export default function TicketReplyForm({ busy, email, onSubmit }: Readonly<TicketReplyFormProps>) {
  const { t, form } = useSchemaForm<TicketReplyValues>(makeTicketReplySchema, { message: '' });
  const { control, handleSubmit, reset } = form;
  const submit = handleSubmit(async (values) => {
    if (await onSubmit(values.message)) reset({ message: '' });
  });
  return (
    <form noValidate onSubmit={submit} aria-label={t('ecommPortal.support.reply')}>
      <Stack spacing={1}>
        <RhfTextField
          control={control}
          name="message"
          label={t('ecommPortal.support.reply')}
          required
          multiline
          minRows={3}
          hint={t('ecommPortal.support.replyHint', { vars: { email } })}
        />
        <DuncitButton type="submit" variant="contained" startIcon={<SendIcon />} loading={busy} sx={{ alignSelf: 'flex-start' }}>
          {t('ecommPortal.support.sendReply')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
