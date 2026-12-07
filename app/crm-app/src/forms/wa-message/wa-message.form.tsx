import { useEffect, useMemo, useState } from 'react';
import { useController, useForm, useWatch } from 'react-hook-form';
import { Text, TextArea, XStack, YStack } from 'tamagui';

import { ComposerMic } from '@/components/composer/ComposerMic';
import { ComposerSend } from '@/components/composer/ComposerSend';
import { ComposerVoiceStatus } from '@/components/composer/ComposerVoiceStatus';
import { IconButton } from '@/components/mobile/IconButton';
import { ProgressLine } from '@/components/ProgressLine';
import { useComposerDictation } from '@/features/dictation/useComposerDictation';
import { useWaAttach } from '@/features/wa/useWaAttach';
import { NO_MEDIA, type WaMediaValue } from '@/features/wa/waMedia';
import { useTranslation } from '@/hooks/useTranslation';
import { WaAiWriteSheet } from '@/screens/wa/WaAiWriteSheet';
import { WaAttached } from '@/screens/wa/WaAttached';
import { WaAttachSheet } from '@/screens/wa/WaAttachSheet';
import { formResolver } from '@/utils/form-resolver';
import {
  makeWaMessageSchema,
  WA_FORM_LIMITS,
  waMessageDefaults,
  type WaMessageValues,
} from './wa-message.types';

interface Props {
  /** Why the person cannot be written to now; turns the box off. */
  disabled: boolean;
  sending: boolean;
  /** Why the last message was refused, already worded. */
  error?: string | null;
  /** Enables Write with AI. */
  leadId?: string;
  /** Text to start from, e.g. a reply AI suggested. */
  initialText?: string;
  /** Answers whether it was sent, so a refused message stays in the box. */
  onSubmit: (values: WaMessageValues) => Promise<boolean>;
}

/** The composer of one message: text or a caption, one file, Write with AI, the mic, Send. */
export function WaMessageForm({
  disabled,
  sending,
  error,
  leadId,
  initialText,
  onSubmit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<WaMessageValues>(makeWaMessageSchema(t)), [t]);
  const [aiOpen, setAiOpen] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit, reset, setValue, formState } = useForm<
    WaMessageValues,
    any,
    WaMessageValues
  >({ defaultValues: { ...waMessageDefaults, text: initialText ?? '' }, resolver });
  const { field } = useController({ control, name: 'text' });
  const [kind, media_url, file_name, mime_type] = useWatch({
    control,
    name: ['kind', 'media_url', 'file_name', 'mime_type'],
  });

  useEffect(() => {
    if (initialText) setValue('text', initialText);
  }, [initialText, setValue]);

  const setMedia = (next: WaMediaValue) => {
    setValue('kind', next.kind);
    setValue('file_name', next.file_name);
    setValue('mime_type', next.mime_type);
    setValue('media_url', next.media_url);
  };
  const attach = useWaAttach(setMedia);
  const dictation = useComposerDictation(field.onChange, 'crm-app/WaMessageForm');
  const submit = handleSubmit(async (values) => {
    if (await onSubmit(values)) reset(waMessageDefaults);
  });
  const send = () => {
    dictation.finish();
    return submit();
  };
  const off = disabled || sending;
  const limit = kind === 'TEXT' ? WA_FORM_LIMITS.text : WA_FORM_LIMITS.caption;
  const label = kind === 'TEXT' ? t('crmWaGen.compose.message') : t('crmWaGen.compose.caption');
  const uploading = t('crmWaGen.media.uploading', { vars: { pct: attach.percent } });
  const problem =
    error ??
    attach.problem ??
    formState.errors.text?.message ??
    formState.errors.media_url?.message;

  return (
    <YStack gap="$2" testID="wa-message-form">
      {problem ? (
        <Text color="$danger" fontSize="$2" role="alert" testID="wa-message-error">
          {problem}
        </Text>
      ) : null}
      <WaAttached
        value={{ kind, media_url, file_name, mime_type }}
        onRemove={() => {
          attach.forget();
          setMedia(NO_MEDIA);
        }}
        disabled={off}
      />
      <XStack alignItems="flex-end" gap="$1">
        <IconButton
          icon={{ name: 'attach-file' }}
          label={attach.uploading ? uploading : t('crmWaGen.media.attach')}
          onPress={attach.choose}
          disabled={off || attach.uploading}
          testID="wa-message-attach"
        />
        <TextArea
          flex={1}
          value={field.value}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          disabled={off}
          placeholder={t('crmWaGen.compose.placeholder')}
          placeholderTextColor="$muted"
          aria-label={label}
          borderColor={formState.errors.text ? '$danger' : '$inputBorder'}
          minHeight={48}
          maxHeight={140}
          testID="wa-message-text"
        />
        {leadId ? (
          <IconButton
            icon={{ name: 'auto-awesome' }}
            label={t('crmWaGen.compose.writeWithAi')}
            onPress={() => setAiOpen(true)}
            disabled={off}
            testID="wa-message-ai"
          />
        ) : null}
        <ComposerMic dictation={dictation} typed={field.value} disabled={off} testID="wa-message" />
        <ComposerSend
          label={t('crmWaGen.compose.send')}
          busy={sending || attach.uploading}
          disabled={off}
          onPress={send}
          testID="wa-message-send"
        />
      </XStack>
      <ComposerVoiceStatus dictation={dictation} testID="wa-message" />
      {attach.uploading ? (
        <>
          <Text color="$muted" fontSize="$1">
            {uploading}
          </Text>
          <ProgressLine value={attach.percent} label={uploading} testID="wa-message-progress" />
        </>
      ) : null}
      <Text color="$muted" fontSize="$1" aria-live="polite">
        {t('crmWaGen.compose.count', { vars: { used: field.value.length, limit } })}
      </Text>
      <WaAttachSheet attach={attach} />
      <WaAiWriteSheet
        open={aiOpen}
        leadId={leadId}
        onClose={() => setAiOpen(false)}
        onUse={(draft) => {
          setValue('text', draft, { shouldDirty: true });
          setAiOpen(false);
        }}
      />
    </YStack>
  );
}
