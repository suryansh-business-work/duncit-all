import { useEffect } from 'react';
import { logs } from '@duncit/logs';
import { CRM_AI_CALL_VOICES, crmAiCallVoiceLabel, crmRealtimeVoiceName } from '@duncit/utils';

import type { ChoiceOption } from '@/components/ChoiceField';
import { CrmAppAiModelOptionsDocument } from '@/graphql/call';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import type { Translate } from '@/i18n/fallback';

/** What `crmAiCallOptions` says a real-time AI call can speak in. */
export interface RealtimeVoices {
  voices: readonly string[];
  default_voice: string;
}

/**
 * The voices an AI Call offers: a real-time call (Vobiz) speaks in the
 * configured Sarvam model's voices, the default named; a turn-by-turn call
 * (Twilio) in the configured Servam list — the portal's voice picker.
 */
export function aiCallVoiceOptions(
  t: Translate,
  realtime: boolean,
  options: RealtimeVoices | null | undefined,
): ChoiceOption[] {
  if (!realtime || !options) {
    return CRM_AI_CALL_VOICES.map((voice) => ({
      value: voice.value,
      label: crmAiCallVoiceLabel(voice, t),
    }));
  }
  const fallback = options.default_voice
    ? t('crm.aiCall.voiceDefaultNamed', {
        vars: { name: crmRealtimeVoiceName(options.default_voice) },
      })
    : t('crm.aiCall.voiceDefault');
  return [
    { value: '', label: fallback },
    ...options.voices.map((voice) => ({ value: voice, label: crmRealtimeVoiceName(voice) })),
  ];
}

export interface AiCallModels {
  /** The switched-on chat models; empty while loading, or when this person may not read them. */
  models: string[];
  /** The model '' runs on. */
  defaultModel: string;
}

const NO_VARS = {};

/**
 * The chat models an AI call can think with (the portal's ModelSelect). The
 * server lets only AI and Tech managers read them; for anyone else the picker
 * stays hidden and the call runs on the default model, and the refusal is logged.
 */
export function useAiCallModels(): AiCallModels {
  const { data, error } = useGqlQuery(CrmAppAiModelOptionsDocument, NO_VARS);
  useEffect(() => {
    if (error) logs.crmApp.warn('crm-app/useAiCallModels', 'modelsUnavailable', { error });
  }, [error]);
  const offered = data?.openAiModelOptions;
  return {
    models: offered?.options.map((model) => model.id) ?? [],
    defaultModel: offered?.default_model ?? '',
  };
}
