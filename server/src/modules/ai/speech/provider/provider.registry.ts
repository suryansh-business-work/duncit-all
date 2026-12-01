import { inSequence } from '@utils/in-sequence';
import { EXTERNAL_PROVIDERS, type SpeechProviderKey } from '../speech.constants';
import type { SpeechProvider } from '../speech.types';
import type { SpeechIntegration } from '../integration/speech.integrations';
import type { SpeechSettings } from '../settings/speechSettings.defaults';
import { effectiveIntegration } from '../settings/speechSettings.service';
import { openAiProvider, sarvamProvider } from './external.providers';
import { localProvider } from './local.provider';
import { whisperConfig, type WhisperConfig } from './whisper.config';

/**
 * Which provider takes a recording, and which one after it.
 *
 * A recording stays on Duncit's own engine unless an administrator decided
 * otherwise. While the engine is off, a feature that used a paid provider
 * before keeps using it, so nothing that works today stops working.
 */

export const PROVIDERS: Readonly<Record<SpeechProviderKey, SpeechProvider>> = {
  LOCAL_WHISPER: localProvider,
  SARVAM: sarvamProvider,
  OPENAI: openAiProvider,
};

export const isExternal = (key: SpeechProviderKey): boolean => EXTERNAL_PROVIDERS.includes(key);

/** The order an administrator's choice and the integration's history give, before asking who is available. */
function wanted(integration: SpeechIntegration, settings: SpeechSettings, config: WhisperConfig): SpeechProviderKey[] {
  const own = effectiveIntegration(settings, integration.key);
  // A provider named for this integration is a decision; it is used alone.
  if (own.provider !== 'AUTO') return [own.provider];
  const local: SpeechProviderKey[] = config.enabled ? ['LOCAL_WHISPER'] : [];
  const legacy = !config.enabled && integration.legacy_provider ? [integration.legacy_provider] : [];
  const mayLeave = config.enabled && config.externalFallback && own.allow_external;
  const preferred = config.fallbackProvider ? [config.fallbackProvider] : settings.provider_priority.filter(isExternal);
  return [...new Set([...local, ...legacy, ...(mayLeave ? preferred : [])])];
}

/** The providers that can take this integration's recordings right now, best first. */
export async function providersFor(integration: SpeechIntegration, settings: SpeechSettings): Promise<SpeechProvider[]> {
  const config = await whisperConfig();
  const order = wanted(integration, settings, config);
  const checked = await inSequence(order, async (key) => ({ key, reason: await PROVIDERS[key].unavailableReason() }));
  return checked.filter((entry) => entry.reason === '').map((entry) => PROVIDERS[entry.key]);
}

/** Whether anything could take this integration's recordings, for a screen deciding to offer the button. */
export async function canTranscribe(integration: SpeechIntegration, settings: SpeechSettings): Promise<boolean> {
  return effectiveIntegration(settings, integration.key).enabled && (await providersFor(integration, settings)).length > 0;
}
