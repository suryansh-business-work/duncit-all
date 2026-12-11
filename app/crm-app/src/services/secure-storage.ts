import * as SecureStore from 'expo-secure-store';
import { DUID_STORAGE_KEY } from '@duncit/user-core';

/**
 * Small values the app keeps between launches, in the Android Keystore-backed
 * secure store: the session token, the install id and the sync checkpoints.
 */
export const STORAGE_KEYS = {
  token: 'duncit_crm_token',
  installId: 'duncit_crm_install_id',
  callCheckpoint: 'duncit_crm_call_checkpoint',
  directorySyncedAt: 'duncit_crm_directory_synced_at',
  syncStatus: 'duncit_crm_sync_status',
  pendingRecordings: 'duncit_crm_pending_recordings',
  features: 'duncit_crm_features',
  recordingSource: 'duncit_crm_recording_source',
  locale: 'duncit_crm_locale',
  colorMode: 'duncit_crm_color_mode',
  colorTheme: 'duncit_crm_color_theme',
  leadCardFacts: 'duncit_crm_lead_card_facts',
  moveLeadsIntro: 'duncit_crm_move_leads_intro',
  dateSettings: 'duncit_crm_date_settings',
  waLeadsView: 'duncit_crm_wa_leads_view',
  demoServer: 'duncit_crm_demo_server',
  // The device id every request carries (x-duid), the same key and shape as the member app's.
  duid: DUID_STORAGE_KEY,
  // Usage analytics: who acknowledged the notice on this phone, and whether they turned it off.
  analyticsConsent: 'duncit_crm_analytics_consent',
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

/** Device preferences that outlive a sign-out (they hold no CRM data). */
const PREFERENCE_KEYS: ReadonlySet<StorageKey> = new Set([
  STORAGE_KEYS.colorMode,
  STORAGE_KEYS.colorTheme,
  STORAGE_KEYS.leadCardFacts,
  STORAGE_KEYS.moveLeadsIntro,
  STORAGE_KEYS.dateSettings,
  STORAGE_KEYS.duid,
  // Where this phone's recorder saves its files: about the phone, not the person.
  STORAGE_KEYS.recordingSource,
  // Per person (it names who answered), so the next one to sign in is asked again.
  STORAGE_KEYS.analyticsConsent,
]);

export const readValue = (key: StorageKey): Promise<string | null> => SecureStore.getItemAsync(key);

export const writeValue = (key: StorageKey, value: string): Promise<void> =>
  SecureStore.setItemAsync(key, value);

export const removeValue = (key: StorageKey): Promise<void> => SecureStore.deleteItemAsync(key);

/** Everything the app stored, gone — sign-out leaves nothing of the CRM behind (only device preferences stay). */
export async function clearAllValues(): Promise<void> {
  const keys = Object.values(STORAGE_KEYS).filter((key) => !PREFERENCE_KEYS.has(key));
  await Promise.all(keys.map((key) => SecureStore.deleteItemAsync(key)));
}
