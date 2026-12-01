import { useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, DialogActions, Stack, Typography } from '@mui/material';
import DoneIcon from '@mui/icons-material/Done';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { BlanksDialog, useBlankGuard } from '../../blanks-form';
import { PLATFORM_LABEL } from '../../../social-accounts-page/copy';
import ByHandNotice from './ByHandNotice';
import { followerMessageMax, followerMessageSchema, messageLength, type FollowerMessageFormProps, type FollowerMessageValues } from './follower-message.types';

/**
 * A message to one follower. One who can be messaged from here is sent it; one
 * who can only be written to in the network's own app is, by hand, and it is
 * recorded here. Whether it may go is checked again on the server.
 */
export default function FollowerMessageForm({ follower, busy, serverError, onSubmit, onCancel }: Readonly<FollowerMessageFormProps>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const max = followerMessageMax(follower);
  const schema = useMemo(() => followerMessageSchema(t, max), [t, max]);
  const { control, handleSubmit, setValue } = useForm<FollowerMessageValues, unknown, FollowerMessageValues>({
    defaultValues: { text: '' },
    resolver: zodResolver(schema) as unknown as Resolver<FollowerMessageValues, unknown, FollowerMessageValues>,
    mode: 'onChange',
  });
  const text = useWatch({ control, name: 'text' });
  const byHand = follower.reach === 'BY_HAND';
  const network = t(PLATFORM_LABEL[follower.platform]);

  const guard = useBlankGuard({
    place: (words) => setValue('text', words, { shouldValidate: true }),
    deliver: async (words, asWritten) => {
      await onSubmit({ text: words.trim(), ...(asWritten ? { allow_placeholders: true } : {}) });
    },
  });
  const submit = handleSubmit((values) => guard.send(values.text));

  return (
    <form noValidate onSubmit={submit} data-testid="follower-message-form">
      <Stack spacing={2} sx={{ pt: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {t('marketing.followers.from', { vars: { account: follower.account_name, network } })}
        </Typography>
        {byHand && <ByHandNotice follower={follower} network={network} text={text} />}
        {!byHand && follower.window_closes_at && (
          <Typography variant="caption" color="text.secondary">
            {t('marketing.followers.windowUntil', { vars: { when: formatDateTime(follower.window_closes_at) } })}
          </Typography>
        )}
        <RhfTextField
          control={control}
          name="text"
          label={t('marketing.followers.words')}
          hint={t('marketing.followers.count', { vars: { used: messageLength(text), max } })}
          multiline
          minRows={4}
          fullWidth
          autoFocus
        />
        {serverError && (
          <Alert severity="error" data-testid="follower-message-error">
            {serverError}
          </Alert>
        )}
      </Stack>
      <DialogActions sx={{ px: 0, pb: 0 }}>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" startIcon={byHand ? <DoneIcon /> : <SendIcon />} loading={busy} data-testid="follower-message-submit">
          {t(byHand ? 'marketing.followers.recordSent' : 'marketing.followers.send')}
        </DuncitButton>
      </DialogActions>
      {guard.dialog && <BlanksDialog max={max} {...guard.dialog} />}
    </form>
  );
}
