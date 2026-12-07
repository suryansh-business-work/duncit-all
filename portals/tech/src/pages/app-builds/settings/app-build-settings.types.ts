import { z } from 'zod';
import type { AppBuildApp, AppBuildSettings } from '../queries';

/** Slack channel IDs look like C0123ABCD (public) or G… (private). */
const CHANNEL_ID_RE = /^[A-Z][A-Z0-9]{4,}$/;

export interface AppBuildSettingsMessages {
  channelFormat: string;
}

/** The channels each application announces its builds in, in the order the form shows them. */
export const APP_CHANNELS = {
  DUNCIT: ['android_channel', 'ios_channel', 'android_staging_channel', 'ios_staging_channel'],
  CRM: ['crm_channel', 'crm_staging_channel'],
  VENUE: ['venue_channel', 'venue_staging_channel'],
} as const satisfies Record<AppBuildApp, readonly (keyof AppBuildSettings)[]>;

export type ChannelField = (typeof APP_CHANNELS)[AppBuildApp][number];

/**
 * Every field optional — an empty value clears that channel. An empty staging
 * channel sends that platform's staging builds to its production channel.
 */
export const appBuildSettingsSchema = (app: AppBuildApp, messages: AppBuildSettingsMessages) => {
  const channel = z
    .string()
    .trim()
    .refine((v) => v === '' || CHANNEL_ID_RE.test(v), messages.channelFormat);
  return z.object(Object.fromEntries(APP_CHANNELS[app].map((field) => [field, channel])));
};

/** Only the application's own channels: saving one app's never touches the other's. */
export type AppBuildSettingsValues = Partial<Record<ChannelField, string>>;

/** What the form opens with, and re-arms to after a save: the channels now stored. */
export const toAppBuildSettingsForm = (app: AppBuildApp, settings: AppBuildSettings): AppBuildSettingsValues =>
  Object.fromEntries(APP_CHANNELS[app].map((field) => [field, settings[field] ?? '']));
