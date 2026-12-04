import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, CardContent, Stack } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { OPENWA_HISTORY_LIMITS } from '@duncit/forms/schemas';
import DateTimeField from '../components/DateTimeField';
import type { AccountView } from '../queries';
import { accountOptions } from '../shared';
import { CHAT_HISTORY_DEFAULTS, FIRST_ACCOUNT, makeChatHistorySchema, type ChatHistoryValues } from './chat-history.types';

interface Props {
  accounts: readonly AccountView[];
  reading: boolean;
  onSubmit: (values: ChatHistoryValues) => void;
}

const FIELD = { xs: 12, sm: 6, lg: 4 } as const;

/** Which chat to read, from which account, how (live or cached), how many and over what time. */
export default function ChatHistoryForm({ accounts, reading, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeChatHistorySchema(t), [t]);
  const { control, handleSubmit } = useForm<ChatHistoryValues>({ resolver: zodResolver(schema), defaultValues: CHAT_HISTORY_DEFAULTS, mode: 'onTouched' });
  const accountChoices = useMemo(() => accountOptions(accounts, FIRST_ACCOUNT, t('openwa.chats.firstAccount'), t), [accounts, t]);
  const modeOptions = [
    { value: 'AUTO', label: t('openwa.chats.modeAuto') },
    { value: 'LIVE', label: t('openwa.chats.modeLive') },
    { value: 'CACHED', label: t('openwa.chats.modeCached') },
  ];
  const { min, max } = OPENWA_HISTORY_LIMITS;
  return (
    <Card variant="outlined">
      <CardContent>
        <form noValidate onSubmit={handleSubmit(onSubmit)} aria-label={t('openwa.chats.formTitle')}>
          <Stack spacing={2}>
            <Grid container spacing={2}>
              <Grid size={FIELD}><RhfSelect control={control} name="account_id" label={t('openwa.chats.account')} options={accountChoices} size="small" /></Grid>
              <Grid size={FIELD}><RhfTextField control={control} name="chat_id" required size="small" label={t('openwa.chats.chatId')} hint={t('openwa.chats.chatIdHint')} /></Grid>
              <Grid size={FIELD}><RhfSelect control={control} name="mode" label={t('openwa.chats.mode')} options={modeOptions} size="small" hint={t('openwa.chats.modeHint')} /></Grid>
              <Grid size={FIELD}><RhfTextField control={control} name="limit" type="number" required size="small" label={t('openwa.chats.limit')} slotProps={{ htmlInput: { min, max, inputMode: 'numeric' } }} /></Grid>
              <Grid size={FIELD}><DateTimeField control={control} name="since" label={t('openwa.chats.since')} /></Grid>
              <Grid size={FIELD}><DateTimeField control={control} name="until" label={t('openwa.chats.until')} /></Grid>
            </Grid>
            <Stack direction="row">
              <DuncitButton type="submit" loading={reading}>
                {t('openwa.chats.read')}
              </DuncitButton>
            </Stack>
          </Stack>
        </form>
      </CardContent>
    </Card>
  );
}
