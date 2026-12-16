import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { callMediaSettings, resolveAgentNumber, type AgentNumber } from './call.config';
import { defaultCallProvider, providerStatuses, type CallProvider, type ProviderStatus } from './call.provider';
import { realtimeSettings, voicesFor } from './realtime/realtime.settings';
import { vobizCallSettings } from './vobiz/vobiz.config';
import { crmCallsAppId } from './vobiz/vobiz.token';
import { defaultDialCode, isValidPhone, toE164 } from './phone';

/**
 * What the portal and the app need to offer a call: each carrier's state, the
 * default one, and the agent leg. The top-level fields describe the default
 * carrier, which is what keeps older clients (that only read `configured`)
 * calling through whichever carrier is set up.
 */

export interface ProviderSetup extends ProviderStatus {
  from_number: string | null;
  recording_enabled: boolean;
  live_transcription: boolean;
  supports_hold: boolean;
  realtime_ai: boolean;
}

async function twilioSetup(status: ProviderStatus): Promise<ProviderSetup> {
  const [from, media] = await Promise.all([getRuntimeEnvValue('TWILIO_PHONE_NUMBER'), callMediaSettings()]);
  return {
    ...status,
    from_number: from.trim() || null,
    recording_enabled: media.record,
    live_transcription: media.liveTranscription,
    supports_hold: true,
    realtime_ai: false,
  };
}

async function vobizSetup(status: ProviderStatus): Promise<ProviderSetup> {
  const [from, settings] = await Promise.all([getRuntimeEnvValue('VOBIZ_PHONE_NUMBER'), vobizCallSettings()]);
  return {
    ...status,
    from_number: from.trim() || null,
    recording_enabled: settings.record,
    live_transcription: settings.liveTranscription,
    supports_hold: false,
    realtime_ai: true,
  };
}

/** The agent leg a Vobiz portal call rings: the caller's own phone, then the VOBIZ entry's shared number. */
async function vobizAgent(userId: string): Promise<AgentNumber | null> {
  const configured = (await vobizCallSettings()).agentNumber;
  return resolveAgentNumber(userId, configured ? [toE164(configured, await defaultDialCode())] : []);
}

export async function crmCallSetup(userId: string, canConfigure: boolean) {
  const statuses = await providerStatuses();
  const [twilio, vobiz, provider] = await Promise.all([
    twilioSetup(statuses[0]),
    vobizSetup(statuses[1]),
    defaultCallProvider(statuses),
  ]);
  const chosen: ProviderSetup = provider === 'VOBIZ' ? vobiz : twilio;
  const agent = provider === 'VOBIZ' ? await vobizAgent(userId) : await resolveAgentNumber(userId);
  // Talking from the browser or app needs Vobiz and this environment's pushed CRM calls application.
  const inApp = vobiz.configured && !!(await crmCallsAppId());
  return {
    configured: chosen.configured,
    missing: chosen.missing,
    from_number: chosen.from_number,
    agent_number: agent?.number ?? null,
    agent_source: agent?.source ?? null,
    recording_enabled: chosen.recording_enabled,
    live_transcription: chosen.live_transcription,
    can_configure: canConfigure,
    provider: provider as CallProvider | null,
    providers: [twilio, vobiz],
    in_app_available: inApp,
  };
}

export async function crmAiCallOptions() {
  const [settings, statuses] = await Promise.all([realtimeSettings(), providerStatuses()]);
  const vobizReady = statuses.find((s) => s.provider === 'VOBIZ')?.configured === true;
  return {
    realtime_available: vobizReady && !!settings.apiKey,
    stt_model: settings.sttModel,
    tts_model: settings.ttsModel,
    voices: [...voicesFor(settings.ttsModel)],
    default_voice: settings.defaultVoice,
  };
}
