import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import {
  crmConfiguredProviders,
  crmPickCallProvider,
  crmProviderRealtimeAi,
  type CrmCallProvider,
  type CrmCallSetupLike,
} from '@duncit/utils';

import { CarrierPicker } from '@/components/CarrierPicker';
import { ChoiceField } from '@/components/ChoiceField';
import { DuncitButton } from '@/components/DuncitButton';
import { ToneChip } from '@/components/ToneChip';
import {
  aiCallVoiceOptions,
  type AiCallModels,
  type RealtimeVoices,
} from '@/features/calls/aiCallOptions';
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
  /** The carriers (crmCallSetup): which can call, the default, which talk in real time. */
  setup?: CrmCallSetupLike | null;
  /** The real-time voices (crmAiCallOptions). */
  realtimeVoices?: RealtimeVoices | null;
  /** The chat models the agent can think with; no picker without any. */
  models?: AiCallModels;
  starting: boolean;
  /** The Static Content picked first: one just added from here, else none (''). */
  initialPromptId: string;
  /** Offers Add Static Content while there is no active prompt. */
  onAddPrompt: () => void;
  onSubmit: (values: AiCallValues) => Promise<void>;
}

const promptLabel = ({ name, language }: AiCallPrompt): string =>
  language && language !== 'auto' ? `${name} · ${language}` : name;

/**
 * Which Static Content the AI agent speaks from, the carrier it calls through,
 * the model it thinks with and the voice it speaks in (the portal's AI Call
 * dialog). Through a real-time carrier (Vobiz) it offers that model's voices.
 */
export function AiCallForm({
  prompts,
  setup = null,
  realtimeVoices = null,
  models,
  starting,
  initialPromptId,
  onAddPrompt,
  onSubmit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(() => formResolver<AiCallValues>(makeAiCallSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit, setValue } = useForm<AiCallValues, any, AiCallValues>({
    defaultValues: {
      ...aiCallDefaults,
      prompt_id: initialPromptId,
      provider: crmPickCallProvider(setup) ?? '',
    },
    resolver,
  });
  const picked = useWatch({ control, name: 'provider' });
  const provider = crmPickCallProvider(setup, picked || null);
  const realtime = crmProviderRealtimeAi(setup, provider);
  const pickCarrier = (next: CrmCallProvider) => {
    setValue('provider', next);
    // The voices differ between real-time and turn-by-turn calls.
    setValue('voice', '');
  };
  const defaultModel = models?.defaultModel;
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
        <>
          <Text color="$muted" fontSize="$2" testID="ai-call-no-prompts">
            {t('crm.aiCall.noPrompts')}
          </Text>
          <DuncitButton
            label={t('crm.callPrompts.add')}
            onPress={onAddPrompt}
            variant="outline"
            fullWidth
            testID="ai-call-add-prompt"
          />
        </>
      ) : null}
      <CarrierPicker
        configured={crmConfiguredProviders(setup)}
        value={provider}
        onChange={pickCarrier}
        testID="ai-call-provider"
      />
      {provider ? (
        <YStack gap="$1" testID="ai-call-engine">
          {realtime ? (
            <XStack>
              <ToneChip
                label={t('crm.aiCall.realtimeBadge')}
                tone="info"
                testID="ai-call-realtime"
              />
            </XStack>
          ) : null}
          <Text color="$muted" fontSize="$2">
            {realtime ? t('crm.aiCall.realtimeHint') : t('crm.aiCall.turnBasedHint')}
          </Text>
        </YStack>
      ) : null}
      {models && models.models.length > 0 ? (
        <ChoiceField
          control={control}
          name="ai_model"
          label={t('crm.aiCall.modelLabel')}
          hint={t('crm.aiCall.modelHint')}
          noneLabel={
            defaultModel
              ? t('shell.aiModels.defaultIs', { vars: { model: defaultModel } })
              : t('shell.aiModels.default')
          }
          options={models.models.map((id) => ({ value: id, label: id }))}
          testID="ai-call-model"
        />
      ) : null}
      <ChoiceField
        control={control}
        name="voice"
        label={t('crm.components.servamVoice')}
        options={aiCallVoiceOptions(t, realtime, realtimeVoices)}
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
