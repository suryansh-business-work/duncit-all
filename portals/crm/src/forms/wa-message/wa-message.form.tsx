import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Stack, TextField } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { ChatMicButton, ChatSendButton, ChatVoiceStrip, formTextSetter, useChatVoice, useTranslation } from '@duncit/shell';
import WaAiWriteDialog from '../../components/wa-shared/WaAiWriteDialog';
import WaMediaField, { type WaMediaValue } from '../../components/wa-shared/WaMediaField';
import { WA_FORM_LIMITS, waMessageDefaults, waMessageSchema } from './wa-message.schema';
import type { WaMessageFormProps, WaMessageFormValues } from './wa-message.types';

/** The composer of one message: text or a caption, one file, Write with AI for a lead. */
export default function WaMessageForm({ disabled = false, sending = false, error, leadId, initialText, onSubmit }: Readonly<WaMessageFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => waMessageSchema(t), [t]);
  const [aiOpen, setAiOpen] = useState(false);
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<WaMessageFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { ...waMessageDefaults, text: initialText ?? '' },
  });
  const [kind, media_url, file_name, mime_type, text] = useWatch({ control, name: ['kind', 'media_url', 'file_name', 'mime_type', 'text'] });

  useEffect(() => {
    if (initialText) setValue('text', initialText);
  }, [initialText, setValue]);

  const setMedia = (next: WaMediaValue) => {
    setValue('kind', next.kind);
    setValue('file_name', next.file_name);
    setValue('mime_type', next.mime_type);
    setValue('media_url', next.media_url);
  };
  const send = handleSubmit(async (values) => {
    if (await onSubmit(values)) reset(waMessageDefaults);
  });
  const off = disabled || sending;
  const putText = (next: string) => setValue('text', next, { shouldDirty: true });
  /** Spoken words go out at once; while a message is on its way they wait in the box. */
  const sendSpoken = (spoken: string) => {
    putText(spoken);
    if (!off) send().catch(() => undefined);
  };
  const voice = useChatVoice({ text, setText: formTextSetter(() => getValues('text'), putText), send: sendSpoken });
  const limit = kind === 'TEXT' ? WA_FORM_LIMITS.text : WA_FORM_LIMITS.caption;
  const label = kind === 'TEXT' ? t('crmWaGen.compose.message') : t('crmWaGen.compose.caption');

  return (
    <>
      <form onSubmit={send} noValidate data-testid="wa-message-form">
        <Stack spacing={1.5}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <ChatVoiceStrip voice={voice} />
          {/* Hidden, not removed, while speaking: what was typed stays. */}
          <Box sx={{ display: voice.speaking ? 'none' : 'block' }}>
          <Controller
            name="text"
            control={control}
            render={({ field }) => (
              <TextField
                {...field}
                fullWidth
                multiline
                minRows={2}
                maxRows={8}
                size="small"
                label={label}
                placeholder={t('crmWaGen.compose.placeholder')}
                disabled={off}
                error={!!errors.text}
                helperText={errors.text?.message ?? t('crmWaGen.compose.count', { vars: { used: text.length, limit } })}
                slotProps={{ htmlInput: { 'data-testid': 'wa-message-text' } }}
              />
            )}
          />
          </Box>
          <WaMediaField value={{ kind, media_url, file_name, mime_type }} onChange={setMedia} error={errors.media_url?.message} disabled={off} />
          <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            {leadId ? (
              <DuncitButton variant="outlined" startIcon={<AutoAwesomeIcon />} disabled={off} onClick={() => setAiOpen(true)}>
                {t('crmWaGen.compose.writeWithAi')}
              </DuncitButton>
            ) : null}
            <ChatMicButton voice={voice} disabled={off || voice.speaking} />
            <ChatSendButton canSend={!off && !voice.speaking} sending={sending} testId="wa-message-send" />
          </Stack>
        </Stack>
      </form>
      <WaAiWriteDialog
        open={aiOpen}
        leadId={leadId}
        onClose={() => setAiOpen(false)}
        onUse={(draft) => {
          setValue('text', draft, { shouldDirty: true });
          setAiOpen(false);
        }}
      />
    </>
  );
}
