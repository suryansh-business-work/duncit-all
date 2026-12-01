import { useMemo, useState } from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { WA_PLACEHOLDERS } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SelectChip } from '@/components/mobile/SelectChip';
import { TextField } from '@/components/TextField';
import type { WaMediaValue } from '@/features/wa/waMedia';
import { useTranslation } from '@/hooks/useTranslation';
import { WaAiWriteSheet } from '@/screens/wa/WaAiWriteSheet';
import { WaMediaField } from '@/screens/wa/WaMediaField';
import { formResolver } from '@/utils/form-resolver';
import { MessageBox, useMessageCursor } from './MessageBox';
import {
  makeWaBroadcastSchema,
  WA_FORM_LIMITS,
  waBroadcastDefaults,
  type WaBroadcastValues,
} from './wa-broadcast.types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Form = UseFormReturn<WaBroadcastValues, any, WaBroadcastValues>;

/** The message's form, held by the screen so going on to the check and back keeps what was written. */
export function useWaBroadcastForm(): Form {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<WaBroadcastValues>(makeWaBroadcastSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return useForm<WaBroadcastValues, any, WaBroadcastValues>({
    defaultValues: waBroadcastDefaults,
    resolver,
  });
}

/** Step 1 of a bulk send: its name, the message with placeholders, and one optional file. */
export function WaBroadcastForm({ form }: Readonly<{ form: Form }>) {
  const { t } = useTranslation();
  const [writing, setWriting] = useState(false);
  const { control, setValue, getValues, formState } = form;
  const [kind, media_url, file_name, mime_type, text] = useWatch({
    control,
    name: ['kind', 'media_url', 'file_name', 'mime_type', 'text'],
  });
  const max = kind === 'TEXT' ? WA_FORM_LIMITS.text : WA_FORM_LIMITS.caption;
  const shouldValidate = formState.isSubmitted;

  const cursor = useMessageCursor();
  const setText = (next: string) => setValue('text', next, { shouldDirty: true, shouldValidate });
  /** Puts a placeholder where the cursor is, replacing what is selected. */
  const insert = (token: string) => setText(cursor.insert(getValues('text'), token));
  const setMedia = (next: WaMediaValue) => {
    setValue('kind', next.kind);
    setValue('file_name', next.file_name);
    setValue('mime_type', next.mime_type);
    setValue('media_url', next.media_url, { shouldDirty: true, shouldValidate });
  };

  return (
    <YStack gap="$3" testID="wa-broadcast-form">
      <TextField
        control={control}
        name="name"
        label={t('crmWaLeads.send.name')}
        hint={t('crmWaLeads.send.nameHint')}
        testID="wa-broadcast-name"
      />
      <MessageBox
        control={control}
        cursor={cursor}
        label={kind === 'TEXT' ? t('crmWaLeads.send.message') : t('crmWaLeads.send.caption')}
        hint={t('crmWaLeads.send.count', { vars: { used: text.length, max } })}
        testID="wa-broadcast-text"
      />
      <YStack gap="$2">
        <Text color="$muted">{t('crmWaLeads.send.insert')}</Text>
        <XStack gap="$2" flexWrap="wrap">
          {WA_PLACEHOLDERS.map((item) => (
            <SelectChip
              key={item.token}
              label={t(item.labelKey)}
              accessibilityLabel={t('crmWaLeads.send.insertToken', {
                vars: { name: t(item.labelKey) },
              })}
              selected={false}
              onPress={() => insert(item.token)}
              testID={`wa-broadcast-insert-${item.token}`}
            />
          ))}
        </XStack>
        <XStack>
          <DuncitButton
            label={t('crmWaLeads.send.writeWithAi')}
            onPress={() => setWriting(true)}
            variant="outline"
            size="sm"
            testID="wa-broadcast-ai"
          />
        </XStack>
      </YStack>
      <WaMediaField
        value={{ kind, media_url, file_name, mime_type }}
        onChange={setMedia}
        error={formState.errors.media_url?.message}
      />
      <WaAiWriteSheet
        open={writing}
        onClose={() => setWriting(false)}
        onUse={(written) => {
          cursor.forget();
          setText(written);
          setWriting(false);
        }}
      />
    </YStack>
  );
}
