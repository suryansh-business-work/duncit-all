import { setAmbientDateSettings } from '@duncit/datetime';
import { logs } from '@duncit/logs';

import { CrmAppDateSettingsDocument } from '@/graphql/localization';
import { gqlRequest } from '@/services/graphql.client';
import { readValue, STORAGE_KEYS, writeValue } from '@/services/secure-storage';

const SCOPE = 'crm-app/date-settings';

interface DateSettings {
  date_format: string;
  time_format: string;
  time_zone: string;
}

/** Every date the app writes, in the admin's pattern and zone, as every portal does. */
const apply = (settings: Partial<DateSettings>) =>
  setAmbientDateSettings({
    dateFormat: settings.date_format,
    timeFormat: settings.time_format,
    timeZone: settings.time_zone,
    timeZoneAware: true,
  });

/** The settings the app last read, or nothing when none were kept or they cannot be read. */
async function saved(): Promise<Partial<DateSettings>> {
  const text = await readValue(STORAGE_KEYS.dateSettings);
  if (!text) return {};
  try {
    return JSON.parse(text) as Partial<DateSettings>;
  } catch (error) {
    logs.crmApp.warn(SCOPE, 'saved', { error });
    return {};
  }
}

/**
 * Dates as the platform's settings say (rule 23): the last known settings at
 * once, so the first screen is already right, then the server's. Without a
 * connection the saved ones stay.
 */
export async function loadDateSettings(): Promise<void> {
  apply(await saved());
  try {
    const { publicAppSettings } = await gqlRequest(CrmAppDateSettingsDocument, undefined, {
      auth: false,
    });
    apply(publicAppSettings);
    await writeValue(STORAGE_KEYS.dateSettings, JSON.stringify(publicAppSettings));
  } catch (error) {
    logs.crmApp.warn(SCOPE, 'load', { error });
  }
}
