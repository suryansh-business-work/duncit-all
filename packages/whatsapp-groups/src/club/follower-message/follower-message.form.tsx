import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { RhfTextField } from '@duncit/forms';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { parseApiError } from '@duncit/utils';
import { MESSAGE_CLUB_WHATSAPP_FOLLOWERS } from '../queries';
import { followerMessageSchema, toFollowerMessageInput, type FollowerMessageForm } from './follower-message.types';

interface Props {
  clubId: string;
  /** When the club last wrote to its followers; it may again a day later. */
  lastSentAt: string | null;
  /** The hub's own page: the send button fills the width. */
  wide?: boolean;
}

/** One update to every follower of the club, on the approved AiSensy template, once a day. */
export default function FollowerMessageCard({ clubId, lastSentAt, wide = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [send, { loading }] = useMutation(MESSAGE_CLUB_WHATSAPP_FOLLOWERS);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const schema = useMemo(
    () =>
      followerMessageSchema({
        short: t('directory.clubs.whatsapp.message.short'),
        long: t('directory.clubs.whatsapp.message.long'),
        https: t('directory.clubs.whatsapp.message.https'),
      }),
    [t],
  );
  const { control, handleSubmit, reset } = useForm<FollowerMessageForm>({ resolver: zodResolver(schema), defaultValues: { update: '', link: '' } });

  const submit = handleSubmit(async (values) => {
    const ok = await confirm({ title: t('directory.clubs.whatsapp.message.confirmTitle'), message: t('directory.clubs.whatsapp.message.confirm'), confirmLabel: t('directory.clubs.whatsapp.message.send') });
    if (!ok) return;
    setResult(null);
    try {
      const { data } = await send({ variables: { clubId, input: toFollowerMessageInput(values) } });
      const answer = data?.messageClubWhatsappFollowers;
      setResult({ ok: true, text: t('directory.clubs.whatsapp.message.sent', { vars: { count: answer?.followers ?? 0, next: answer ? formatDateTime(answer.next_allowed_at) : '' } }) });
      reset();
    } catch (failure) {
      setResult({ ok: false, text: parseApiError(failure) });
    }
  });

  return (
    <Box component="form" noValidate onSubmit={submit} data-testid="club-wa-follower-message">
      <Stack spacing={2}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('directory.clubs.whatsapp.message.hint')}
        </Typography>
        {lastSentAt && <Alert severity="info">{t('directory.clubs.whatsapp.message.last', { vars: { when: formatDateTime(lastSentAt) } })}</Alert>}
        <RhfTextField control={control} name="update" label={t('directory.clubs.whatsapp.message.update')} multiline minRows={2} />
        <RhfTextField control={control} name="link" label={t('directory.clubs.whatsapp.message.link')} hint={t('directory.clubs.whatsapp.message.linkHint')} />
        {result && <Alert severity={result.ok ? 'success' : 'error'}>{result.text}</Alert>}
        <PinnedAction testId="club-wa-follower-bar">
          <div>
            <DuncitButton type="submit" variant="contained" fullWidth={wide} startIcon={<SendIcon />} disabled={loading} data-testid="club-wa-follower-message-send">
              {t('directory.clubs.whatsapp.message.send')}
            </DuncitButton>
          </div>
        </PinnedAction>
      </Stack>
    </Box>
  );
}
