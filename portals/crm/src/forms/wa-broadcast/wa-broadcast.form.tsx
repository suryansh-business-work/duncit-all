import { useMemo, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Chip, Stack, TextField, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { WA_FORM_LIMITS, WA_SEND_KINDS } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { WA_PLACEHOLDERS } from '@duncit/utils';
import WaAiWriteDialog from '../../components/wa-shared/WaAiWriteDialog';
import WaMediaField from '../../components/wa-shared/WaMediaField';
import { waBroadcastSchema } from './wa-broadcast.schema';
import type { WaBroadcastFormProps, WaBroadcastValues } from './wa-broadcast.types';

/** Step 1 of a bulk send: its name, the message with placeholders, and one optional file. */
export default function WaBroadcastForm({ formId, defaultValues, onSubmit }: Readonly<WaBroadcastFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => waBroadcastSchema(t), [t]);
  const [writing, setWriting] = useState(false);
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitted },
  } = useForm<WaBroadcastValues>({ resolver: zodResolver(schema), defaultValues });
  const [kind, media_url, file_name, mime_type, text] = useWatch({ control, name: ['kind', 'media_url', 'file_name', 'mime_type', 'text'] });
  const limit = kind === 'TEXT' ? WA_FORM_LIMITS.text : WA_FORM_LIMITS.caption;

  const setText = (next: string) => setValue('text', next, { shouldDirty: true, shouldValidate: isSubmitted });

  /** Puts a placeholder where the cursor is, replacing what is selected. */
  const insert = (token: string) => {
    const now = getValues('text');
    const from = textRef.current?.selectionStart ?? now.length;
    const to = textRef.current?.selectionEnd ?? from;
    setText(`${now.slice(0, from)}${token}${now.slice(to)}`);
    textRef.current?.focus();
  };

  const setMedia = (next: { kind: string; media_url: string; file_name: string; mime_type: string }) => {
    setValue('kind', WA_SEND_KINDS.find((item) => item === next.kind) ?? 'TEXT');
    setValue('file_name', next.file_name);
    setValue('mime_type', next.mime_type);
    setValue('media_url', next.media_url, { shouldDirty: true, shouldValidate: isSubmitted });
  };

  return (
    <>
      <form id={formId} onSubmit={handleSubmit(onSubmit)} noValidate data-testid="wa-broadcast-form">
        <Stack spacing={2}>
          <RhfTextField
            control={control}
            name="name"
            size="small"
            required
            label={t('crmWaLeads.send.name')}
            hint={t('crmWaLeads.send.nameHint')}
          />
          <Controller
            name="text"
            control={control}
            render={({ field: { ref, ...field } }) => (
              <TextField
                {...field}
                inputRef={(el: HTMLTextAreaElement | null) => {
                  ref(el);
                  textRef.current = el;
                }}
                size="small"
                label={kind === 'TEXT' ? t('crmWaLeads.send.message') : t('crmWaLeads.send.caption')}
                required={kind === 'TEXT'}
                multiline
                minRows={5}
                fullWidth
                error={!!errors.text}
                helperText={errors.text?.message ?? t('crmWaLeads.send.count', { vars: { used: text.length, max: limit } })}
              />
            )}
          />
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('crmWaLeads.send.insert')}
            </Typography>
            {WA_PLACEHOLDERS.map((item) => (
              <Chip
                key={item.token}
                size="small"
                variant="outlined"
                label={t(item.labelKey)}
                aria-label={t('crmWaLeads.send.insertToken', { vars: { name: t(item.labelKey) } })}
                onClick={() => insert(item.token)}
              />
            ))}
            <DuncitButton size="small" startIcon={<AutoAwesomeIcon />} onClick={() => setWriting(true)}>
              {t('crmWaLeads.send.writeWithAi')}
            </DuncitButton>
          </Stack>
          <WaMediaField value={{ kind, media_url, file_name, mime_type }} onChange={setMedia} error={errors.media_url?.message} />
        </Stack>
      </form>
      {/* Outside the form: the dialog's own form would submit this one too, as React events follow the tree. */}
      <WaAiWriteDialog
        open={writing}
        onClose={() => setWriting(false)}
        onUse={(written) => {
          setText(written);
          setWriting(false);
        }}
      />
    </>
  );
}
