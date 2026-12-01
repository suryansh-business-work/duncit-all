import { useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, DialogActions, MenuItem, Stack, Typography } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { BlanksDialog, useBlankGuard } from '../../direct-messages/blanks-form';
import { PLATFORM_LABEL } from '../../social-accounts-page/copy';
import OpenInNetwork from './OpenInNetwork';
import {
  blankNewMessageValues,
  messageLength,
  newMessageMax,
  newMessageSchema,
  type NewMessageFormProps,
  type NewMessageFormValues,
} from './new-message.types';

/** Who to write to, from which account, and what to say. Meta's window is checked on the server, which has the last word. */
export default function NewMessageForm({ accounts, busy, serverError, strangerPage = null, onSubmit, onCancel }: Readonly<NewMessageFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => newMessageSchema(t, accounts), [t, accounts]);
  const { control, handleSubmit, reset, setValue, getValues } = useForm<NewMessageFormValues, unknown, NewMessageFormValues>({
    defaultValues: blankNewMessageValues(accounts),
    resolver: zodResolver(schema) as unknown as Resolver<NewMessageFormValues, unknown, NewMessageFormValues>,
    mode: 'onChange',
  });
  const [accountId, recipient, text] = useWatch({ control, name: ['account_id', 'recipient', 'text'] });
  const max = newMessageMax(accounts, accountId);
  const none = accounts.length === 0;
  // Only while the form still names who was refused: words for someone else must not open this person's page.
  const named = strangerPage?.account_id === accountId && strangerPage.recipient === recipient.trim();
  const sender = named ? accounts.find((account) => account.id === accountId) : undefined;

  const guard = useBlankGuard({
    place: (words) => setValue('text', words, { shouldValidate: true }),
    deliver: async (words, asWritten) => {
      // Through the schema again: what goes is trimmed the way the form checked it.
      const values = schema.parse({ ...getValues(), text: words });
      if (await onSubmit(asWritten ? { ...values, allow_placeholders: true } : values)) reset(blankNewMessageValues(accounts));
    },
  });
  const submit = handleSubmit((values) => guard.send(values.text));

  return (
    <form noValidate onSubmit={submit} data-testid="new-message-form">
      <Stack spacing={2} sx={{ pt: 1 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.inbox.newMessageRule')}
        </Typography>
        {none ? (
          <Alert severity="info" data-testid="new-message-no-accounts">
            {t('marketing.inbox.newMessageNoAccounts')}
          </Alert>
        ) : (
          <>
            <RhfTextField control={control} name="account_id" label={t('marketing.inbox.newMessageAccount')} select fullWidth>
              {accounts.map((account) => (
                <MenuItem key={account.id} value={account.id}>
                  {[account.name, t(PLATFORM_LABEL[account.platform])].filter(Boolean).join(' · ')}
                </MenuItem>
              ))}
            </RhfTextField>
            <RhfTextField
              control={control}
              name="recipient"
              label={t('marketing.inbox.newMessageRecipient')}
              hint={t('marketing.inbox.newMessageRecipientHint')}
              autoComplete="off"
              fullWidth
            />
            <RhfTextField
              control={control}
              name="text"
              label={t('marketing.inbox.newMessageText')}
              hint={t('marketing.inbox.newMessageCount', { vars: { used: messageLength(text), max } })}
              multiline
              minRows={3}
              fullWidth
            />
          </>
        )}
        {serverError && (
          <Alert severity="error" data-testid="new-message-error">
            {serverError}
            {strangerPage && sender && <OpenInNetwork url={strangerPage.url} network={t(PLATFORM_LABEL[sender.platform])} text={text} />}
          </Alert>
        )}
      </Stack>
      <DialogActions sx={{ px: 0, pb: 0 }}>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" startIcon={<SendIcon />} loading={busy} disabled={none} data-testid="new-message-send">
          {t('marketing.inbox.send')}
        </DuncitButton>
      </DialogActions>
      {guard.dialog && <BlanksDialog max={max} {...guard.dialog} />}
    </form>
  );
}
