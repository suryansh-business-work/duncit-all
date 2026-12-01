import { useMemo, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import ReplyOptionFields, { type ReplyOptionNames } from './ReplyOptionFields';
import { PURPOSE_COPY } from './copy';
import { replyOptionsInput, replyOptionsSchema, type ReplyOptionsFormProps, type SocialReplyOptions } from './reply-options.types';

const NAMES: ReplyOptionNames<SocialReplyOptions> = { basis: 'basis', prompt: 'prompt', language: 'language' };

/** How the AI writes into this chat: by its history or by a prompt, and in which language. */
export default function ReplyOptionsForm({ purpose, initial, detected, busy, onSubmit, onCancel }: Readonly<ReplyOptionsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => replyOptionsSchema(t), [t]);
  const { control, handleSubmit } = useForm<SocialReplyOptions>({ defaultValues: { ...initial }, resolver: zodResolver(schema) });
  const copy = PURPOSE_COPY[purpose];

  const submit = (event: FormEvent<HTMLFormElement>) => {
    // The dialog is drawn over the composer's form: its submit must not be the message's.
    event.stopPropagation();
    return handleSubmit((values) => onSubmit(replyOptionsInput(values)))(event);
  };

  return (
    <form noValidate onSubmit={submit} data-testid="reply-options-form">
      <Stack spacing={2} sx={{ pt: 1 }}>
        {copy.notice && <Alert severity="info">{t(copy.notice)}</Alert>}
        <ReplyOptionFields control={control} names={NAMES} promptHint={copy.promptHint} detected={detected} />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton onClick={onCancel} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" startIcon={<AutoAwesomeIcon />} loading={busy} data-testid="reply-options-submit">
            {t(copy.submit)}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
