import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { CRM_AI_CALL_VOICES, crmAiCallVoiceLabel } from '@duncit/utils';

import { ChoiceField } from '@/components/ChoiceField';
import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { aiCallDefaults, makeAiCallSchema, type AiCallValues } from './ai-call.types';

/** One active Static Content prompt. */
export interface AiCallPrompt {
  id: string;
  name: string;
  language: string;
}

interface Props {
  prompts: readonly AiCallPrompt[];
  starting: boolean;
  onSubmit: (values: AiCallValues) => Promise<void>;
}

const promptLabel = ({ name, language }: AiCallPrompt): string =>
  language && language !== 'auto' ? `${name} · ${language}` : name;

/** Which Static Content the AI agent speaks from, and in which voice (the portal's AI Call dialog). */
export function AiCallForm({ prompts, starting, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<AiCallValues>(makeAiCallSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit } = useForm<AiCallValues, any, AiCallValues>({
    defaultValues: aiCallDefaults,
    resolver,
  });
  return (
    <YStack gap="$3">
      <Text color="$muted">{t('crm.aiCall.intro')}</Text>
      <ChoiceField
        control={control}
        name="prompt_id"
        label={t('crm.components.staticContentPrompt')}
        options={prompts.map((prompt) => ({ value: prompt.id, label: promptLabel(prompt) }))}
        testID="ai-call-prompt"
      />
      {prompts.length === 0 ? (
        <Text color="$muted" fontSize="$2" testID="ai-call-no-prompts">
          {t('crm.aiCall.noPrompts')}
        </Text>
      ) : null}
      <ChoiceField
        control={control}
        name="voice"
        label={t('crm.components.servamVoice')}
        options={CRM_AI_CALL_VOICES.map((voice) => ({
          value: voice.value,
          label: crmAiCallVoiceLabel(voice, t),
        }))}
        testID="ai-call-voice"
      />
      <Text color="$muted" fontSize="$2">
        {t('crm.components.voiceTheAiAgentSpeaksIn')}
      </Text>
      <DuncitButton
        label={starting ? t('crm.aiCall.placing') : t('crm.aiCall.start')}
        onPress={handleSubmit(onSubmit)}
        loading={starting}
        disabled={prompts.length === 0}
        fullWidth
        testID="ai-call-start"
      />
    </YStack>
  );
}
