import type { CrmCallProvider } from '@duncit/utils';

/**
 * A carrier's environment entry (TWILIO or VOBIZ) as the app edits it — pure,
 * so the screen and the tests share one reading. Field names are the env
 * registry's (server/src/modules/platform/envEntry/env-registry.json › TWILIO,
 * VOBIZ): both have an account id (Twilio's account_sid, Vobiz's auth_id), an
 * auth token, the caller-ID number and an optional agent number.
 */

/** The registry name of each carrier's account field. */
export const CARRIER_ACCOUNT_FIELD: Readonly<Record<CrmCallProvider, string>> = {
  TWILIO: 'account_sid',
  VOBIZ: 'auth_id',
};

/** The form's fields; `account` is sent under the carrier's own account field name. */
export const CARRIER_FIELDS = [
  'account',
  'auth_token',
  'phone_number',
  'agent_phone_number',
] as const;
export type CarrierField = (typeof CARRIER_FIELDS)[number];
export type CarrierValues = Record<CarrierField, string>;

/** Each carrier's own copy on the settings screen (literal keys for the localization gate). */
export const CARRIER_COPY: Readonly<
  Record<
    CrmCallProvider,
    {
      title: string;
      editSettings: string;
      unlockBody: string;
      saved: string;
      accountHint: string;
      phoneHint: string;
      agentHint: string;
    }
  >
> = {
  TWILIO: {
    title: 'crmApp.twilio.title',
    editSettings: 'crmApp.twilio.editSettings',
    unlockBody: 'crmApp.twilio.unlockBody',
    saved: 'crmApp.twilio.saved',
    accountHint: 'crmApp.twilio.accountSidHint',
    phoneHint: 'crmApp.twilio.phoneHint',
    agentHint: 'crmApp.twilio.agentHint',
  },
  VOBIZ: {
    title: 'crmApp.vobiz.title',
    editSettings: 'crmApp.vobiz.editSettings',
    unlockBody: 'crmApp.vobiz.unlockBody',
    saved: 'crmApp.vobiz.saved',
    accountHint: 'crmApp.vobiz.authIdHint',
    phoneHint: 'crmApp.vobiz.phoneHint',
    agentHint: 'crmApp.vobiz.agentHint',
  },
};

export interface CarrierEntry {
  id: string;
  name: string;
  is_default: boolean;
  is_active: boolean;
  config: readonly { key: string; value: string }[];
  secrets: readonly { key: string; present: boolean }[];
  last_test_ok?: boolean | null;
}

/** The entry the call line reads: the category's default, else an active one, else the first. */
export function pickCarrierEntry(
  entries: readonly CarrierEntry[] | undefined,
): CarrierEntry | null {
  if (!entries?.length) return null;
  return (
    entries.find((e) => e.is_default) ?? entries.find((e) => e.is_active) ?? entries[0] ?? null
  );
}

const registryKey = (provider: CrmCallProvider, field: CarrierField): string =>
  field === 'account' ? CARRIER_ACCOUNT_FIELD[provider] : field;

/**
 * The form's starting values. The auth token is never put back in the form:
 * it is write-only here, and a blank one on save keeps what is stored.
 */
export function carrierFormValues(
  provider: CrmCallProvider,
  entry: CarrierEntry | null,
): CarrierValues {
  const value = (field: CarrierField) =>
    entry?.config.find((p) => p.key === registryKey(provider, field))?.value ?? '';
  return {
    account: value('account'),
    auth_token: '',
    phone_number: value('phone_number'),
    agent_phone_number: value('agent_phone_number'),
  };
}

/** Whether a token is already saved (so leaving the field blank keeps it). */
export const hasSavedToken = (entry: CarrierEntry | null): boolean =>
  Boolean(
    entry?.secrets.find((s) => s.key === 'has_auth_token' || s.key === 'auth_token')?.present,
  );

/**
 * The pairs to send, under the carrier's registry names. A blank token is left
 * out, so the stored one stays (the server never overwrites a secret with
 * blank either); every other field is sent as typed, trimmed, so clearing the
 * optional agent number clears it.
 */
export function carrierConfigPairs(
  provider: CrmCallProvider,
  values: CarrierValues,
): { key: string; value: string }[] {
  return CARRIER_FIELDS.flatMap((field) => {
    const value = values[field].trim();
    if (field === 'auth_token' && !value) return [];
    return [{ key: registryKey(provider, field), value }];
  });
}
