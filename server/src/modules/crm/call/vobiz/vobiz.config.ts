import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { getWebhookBaseUrl } from '../webhookBase';
import { DEFAULT_RECORDING_NOTICE } from '../call.config';
import { VOBIZ_API_BASE, type VobizAuth } from './vobiz.client';

/** The Tech portal's VOBIZ entry, ready to place calls: credentials, caller ID and the webhook base. */
export interface VobizCreds extends VobizAuth {
  fromNumber: string;
  baseUrl: string;
}

const REQUIRED = [
  ['VOBIZ_AUTH_ID', 'auth_id'],
  ['VOBIZ_AUTH_TOKEN', 'auth_token'],
  ['VOBIZ_PHONE_NUMBER', 'phone_number'],
] as const;

/** Only an explicit "false" turns a switch off, so an unset switch is on. */
const switchOn = (raw: string) => raw.trim().toLowerCase() !== 'false';

/** The account's API credentials alone (balance, CDRs, recordings), or null while either is missing. */
export async function vobizAuth(): Promise<VobizAuth | null> {
  const [authId, authToken, apiBase] = await Promise.all([
    getRuntimeEnvValue('VOBIZ_AUTH_ID'),
    getRuntimeEnvValue('VOBIZ_AUTH_TOKEN'),
    getRuntimeEnvValue('VOBIZ_API_BASE_URL'),
  ]);
  if (!authId.trim() || !authToken.trim()) return null;
  return { authId: authId.trim(), authToken: authToken.trim(), apiBase: apiBase.trim() || VOBIZ_API_BASE };
}

/** Everything a call needs, or null while any of the three required VOBIZ keys is missing. */
export async function vobizCreds(): Promise<VobizCreds | null> {
  const [auth, fromNumber] = await Promise.all([vobizAuth(), getRuntimeEnvValue('VOBIZ_PHONE_NUMBER')]);
  if (!auth || !fromNumber.trim()) return null;
  return { ...auth, fromNumber: fromNumber.trim(), baseUrl: await getWebhookBaseUrl() };
}

/** Which required VOBIZ keys are still empty, by their Tech portal field name. */
export async function missingVobizFields(): Promise<string[]> {
  const values = await Promise.all(REQUIRED.map(([key]) => getRuntimeEnvValue(key)));
  return REQUIRED.filter((_, i) => !values[i].trim()).map(([, field]) => field);
}

export interface VobizCallSettings {
  /** Vobiz is the carrier CRM calls use when the caller does not pick one. */
  preferred: boolean;
  record: boolean;
  liveTranscription: boolean;
  /** BCP-47 the live transcription listens for; `auto` lets the model detect it. */
  language: string;
  /** Spoken to the lead first whenever the call is recorded or transcribed. */
  notice: string;
  /** The currency the account's balance and call costs are read in. */
  currency: string;
  /** The agent leg's own number from the VOBIZ entry, '' when there is none. */
  agentNumber: string;
}

export async function vobizCallSettings(): Promise<VobizCallSettings> {
  const [preferred, record, live, language, notice, currency, agent] = await Promise.all([
    getRuntimeEnvValue('VOBIZ_PREFERRED'),
    getRuntimeEnvValue('VOBIZ_RECORD_CALLS'),
    getRuntimeEnvValue('VOBIZ_LIVE_TRANSCRIPTION'),
    getRuntimeEnvValue('VOBIZ_TRANSCRIPTION_LANGUAGE'),
    getRuntimeEnvValue('VOBIZ_RECORDING_NOTICE'),
    getRuntimeEnvValue('VOBIZ_CURRENCY'),
    getRuntimeEnvValue('VOBIZ_AGENT_PHONE_NUMBER'),
  ]);
  return {
    preferred: switchOn(preferred),
    record: switchOn(record),
    liveTranscription: switchOn(live),
    language: language.trim() || 'auto',
    notice: notice.trim() || DEFAULT_RECORDING_NOTICE,
    currency: (currency.trim() || 'INR').toUpperCase(),
    agentNumber: agent.trim(),
  };
}

/** Where Vobiz opens the call's audio stream: the webhook base on the WebSocket scheme. */
export const streamUrl = (baseUrl: string): string => `${baseUrl.replace(/^http/, 'ws')}/vobiz/stream`;
