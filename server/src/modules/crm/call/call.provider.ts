import { missingTwilioFields } from './call.config';
import { missingVobizFields, vobizCallSettings } from './vobiz/vobiz.config';

/**
 * Which carrier places a CRM call. Twilio and Vobiz are both set up in the
 * Tech portal; a caller may name one, otherwise Vobiz is used whenever it is
 * configured and its "Use for CRM calls" switch is on, and Twilio otherwise.
 * A log remembers its carrier (`metadata.provider`), so every later webhook,
 * control and reconcile goes back to the carrier that placed it.
 */

export const CALL_PROVIDERS = ['TWILIO', 'VOBIZ'] as const;
export type CallProvider = (typeof CALL_PROVIDERS)[number];

export const isCallProvider = (value: unknown): value is CallProvider =>
  typeof value === 'string' && (CALL_PROVIDERS as readonly string[]).includes(value);

export interface ProviderStatus {
  provider: CallProvider;
  configured: boolean;
  missing: string[];
}

export async function providerStatuses(): Promise<ProviderStatus[]> {
  const [twilio, vobiz] = await Promise.all([missingTwilioFields(), missingVobizFields()]);
  return [
    { provider: 'TWILIO', configured: twilio.length === 0, missing: twilio },
    { provider: 'VOBIZ', configured: vobiz.length === 0, missing: vobiz },
  ];
}

/** The carrier a call goes through when the caller names none; null when neither is configured. */
export async function defaultCallProvider(statuses?: ProviderStatus[]): Promise<CallProvider | null> {
  const list = statuses ?? (await providerStatuses());
  const ready = (p: CallProvider) => list.find((s) => s.provider === p)?.configured === true;
  if (ready('VOBIZ') && (!ready('TWILIO') || (await vobizCallSettings()).preferred)) return 'VOBIZ';
  if (ready('TWILIO')) return 'TWILIO';
  return null;
}

/**
 * The carrier for one call: the one asked for, else the default. A named
 * carrier that is not configured is NOT swapped for the other one: the agent
 * asked for it, so the refusal names it.
 */
export async function resolveCallProvider(requested?: string | null): Promise<CallProvider> {
  if (isCallProvider(requested)) return requested;
  return (await defaultCallProvider()) ?? 'TWILIO';
}

/** The carrier a log was placed through; logs from before Vobiz are all Twilio. */
export const providerOfLog = (metadata: Record<string, unknown> | null | undefined): CallProvider =>
  metadata?.provider === 'VOBIZ' ? 'VOBIZ' : 'TWILIO';
