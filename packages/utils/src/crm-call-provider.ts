/**
 * Which carrier a CRM call goes through (Twilio or Vobiz), shared by the CRM
 * portal and the Duncit CRM app so both offer the same choice, the same
 * "configure" link and the same cost wording. Framework-free on purpose.
 */

export const CRM_CALL_PROVIDERS = ['TWILIO', 'VOBIZ'] as const;
export type CrmCallProvider = (typeof CRM_CALL_PROVIDERS)[number];

/** One carrier as `crmCallSetup.providers` describes it. */
export interface CrmCallProviderSetupLike {
  provider: CrmCallProvider;
  configured: boolean;
  missing: readonly string[];
  from_number?: string | null;
  supports_hold?: boolean;
  realtime_ai?: boolean;
}

export interface CrmCallSetupLike {
  configured: boolean;
  from_number?: string | null;
  agent_number?: string | null;
  provider?: CrmCallProvider | null;
  providers?: readonly CrmCallProviderSetupLike[] | null;
}

export const CRM_CALL_PROVIDER_LABEL_KEYS: Readonly<Record<CrmCallProvider, string>> = {
  TWILIO: 'crm.call.providerTwilio',
  VOBIZ: 'crm.call.providerVobiz',
};

/** The Tech portal field names each carrier's entry needs, with the copy that names them. */
export const CRM_CALL_PROVIDER_FIELD_KEYS: Readonly<Record<CrmCallProvider, Readonly<Record<string, string>>>> = {
  TWILIO: {
    account_sid: 'crm.call.fieldAccountSid',
    auth_token: 'crm.call.fieldAuthToken',
    phone_number: 'crm.call.fieldPhoneNumber',
  },
  VOBIZ: {
    auth_id: 'crm.call.fieldAuthId',
    auth_token: 'crm.call.fieldAuthToken',
    phone_number: 'crm.call.fieldPhoneNumber',
  },
};

export const isCrmCallProvider = (value: unknown): value is CrmCallProvider =>
  typeof value === 'string' && (CRM_CALL_PROVIDERS as readonly string[]).includes(value);

/** The carrier a *_NOT_CONFIGURED refusal names, or null for any other code. */
export function crmNotConfiguredProvider(code: string | null | undefined): CrmCallProvider | null {
  if (code === 'TWILIO_NOT_CONFIGURED') return 'TWILIO';
  if (code === 'VOBIZ_NOT_CONFIGURED') return 'VOBIZ';
  return null;
}

/** The Tech portal section that edits a carrier's entry (`?section=…`). */
export const crmProviderTechSection = (provider: CrmCallProvider): string => provider;

export const crmProviderSetup = (
  setup: CrmCallSetupLike | null | undefined,
  provider: CrmCallProvider | null | undefined,
): CrmCallProviderSetupLike | null => setup?.providers?.find((p) => p.provider === provider) ?? null;

/** Carriers that can place calls right now. */
export const crmConfiguredProviders = (setup: CrmCallSetupLike | null | undefined): CrmCallProvider[] =>
  (setup?.providers ?? []).filter((p) => p.configured).map((p) => p.provider);

/**
 * The carrier a call will use: the one picked when it can place calls, else
 * the server's default. A server older than carriers answers no list: the
 * default stays null and the call goes through whatever the server uses.
 */
export function crmPickCallProvider(
  setup: CrmCallSetupLike | null | undefined,
  chosen?: CrmCallProvider | null,
): CrmCallProvider | null {
  if (chosen && crmProviderSetup(setup, chosen)?.configured) return chosen;
  return setup?.provider ?? null;
}

/** Whether the picked carrier's portal calls can be muted and held. Unknown carriers (older servers) can. */
export const crmProviderSupportsHold = (setup: CrmCallSetupLike | null | undefined, provider: CrmCallProvider | null | undefined): boolean =>
  crmProviderSetup(setup, provider)?.supports_hold ?? true;

/** Whether an AI call through this carrier talks in real time (streamed) rather than turn by turn. */
export const crmProviderRealtimeAi = (setup: CrmCallSetupLike | null | undefined, provider: CrmCallProvider | null | undefined): boolean =>
  crmProviderSetup(setup, provider)?.realtime_ai ?? false;

/**
 * A call's cost as the logs show it, e.g. "₹1.25". Empty when the carrier
 * has not reported one yet; an unknown currency code is shown beside the amount.
 */
export function crmFormatCallCost(amount: number | null | undefined, currency: string | null | undefined, locale = 'en-IN'): string {
  if (amount == null || !Number.isFinite(amount)) return '';
  const code = (currency ?? '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return amount.toFixed(2);
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: code, maximumFractionDigits: 4, minimumFractionDigits: 2 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${code}`;
  }
}

/** A real-time voice as the pickers show it: Sarvam's lowercase speaker name, capitalised. */
export const crmRealtimeVoiceName = (voice: string): string => (voice ? voice.charAt(0).toUpperCase() + voice.slice(1) : '');
