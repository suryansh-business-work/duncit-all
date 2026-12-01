import { z } from 'zod';

import type { Translate } from './translate';

/**
 * Where each Duncit CRM build is published on Slack: CRM Mobile App › Settings
 * in the CRM portal and in the app itself. A channel is one the Duncit bot can
 * see (the server refuses anything else) or empty, which falls back:
 * staging to production to the Android builds channel.
 */
export function makeCrmAppChannelsSchema(t: Translate, channelIds: readonly string[]) {
  const known = new Set(channelIds);
  const channel = z
    .string()
    .trim()
    .refine((id) => id === '' || known.has(id), t('crm.downloadApp.settings.channelUnknown'));
  return z.object({ production_channel: channel, staging_channel: channel });
}

export type CrmAppChannelsValues = z.infer<ReturnType<typeof makeCrmAppChannelsSchema>>;

/** The stored channels as the form holds them: empty where none is set. */
export const toCrmAppChannelsForm = (settings: {
  production_channel?: string | null;
  staging_channel?: string | null;
}): CrmAppChannelsValues => ({
  production_channel: settings.production_channel ?? '',
  staging_channel: settings.staging_channel ?? '',
});
