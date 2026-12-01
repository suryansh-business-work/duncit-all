import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  makeWaAiMessageSchema,
  waAiMessageDefaults,
  type WaAiMessageValues,
} from './wa-ai-write.types';

interface Props {
  busy: boolean;
  /** A draft is there already, so the button asks for another. */
  again: boolean;
  onSubmit: (values: WaAiMessageValues) => void;
}

/** What the message is for, its tone and its language. */
export function WaAiWriteForm({ busy, again, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<WaAiMessageValues>(makeWaAiMessageSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit } = useForm<WaAiMessageValues, any, WaAiMessageValues>({
    defaultValues: waAiMessageDefaults,
    resolver,
  });
  return (
    <YStack gap="$3">
      <TextField
        control={control}
        name="goal"
        label={t('crmWaGen.ai.goal')}
        hint={t('crmWaGen.ai.goalHint')}
        multiline
        testID="wa-ai-goal"
      />
      <TextField control={control} name="tone" label={t('crmWaGen.ai.tone')} testID="wa-ai-tone" />
      <TextField
        control={control}
        name="language"
        label={t('crmWaGen.ai.language')}
        testID="wa-ai-language"
      />
      <DuncitButton
        label={again ? t('crmWaGen.ai.writeAgain') : t('crmWaGen.ai.write')}
        onPress={handleSubmit(onSubmit)}
        variant={again ? 'outline' : 'solid'}
        loading={busy}
        fullWidth
        testID="wa-ai-write"
      />
    </YStack>
  );
}
