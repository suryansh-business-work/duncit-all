import { z } from 'zod';
import type { AppBuildApp, AppBuildSettings } from '../queries';

/** Slack channel IDs look like C0123ABCD (public) or G… (private). */
const CHANNEL_ID_RE = /^[A-Z][A-Z0-9]{4,}$/;

export interface AppBuildSettingsMessages {
  channelFormat: string;
}

/** A studio app's pair: its entry in the settings' `app_channels`. */
const STUDIO_CHANNELS = ['channel', 'staging_channel'] as const;
type StudioChannelField = (typeof STUDIO_CHANNELS)[number];

export type ChannelField =
  | 'android_channel'
  | 'ios_channel'
  | 'android_staging_channel'
  | 'ios_staging_channel'
  | 'crm_channel'
  | 'crm_staging_channel'
  | StudioChannelField;

/** The member app's and Duncit CRM's channels are fields of their own on the settings. */
const OWN_CHANNELS: Partial<Record<AppBuildApp, readonly Exclude<ChannelField, StudioChannelField>[]>> = {
  DUNCIT: ['android_channel', 'ios_channel', 'android_staging_channel', 'ios_staging_channel'],
  CRM: ['crm_channel', 'crm_staging_channel'],
};

/** The channels an application announces its builds in, in the order the form shows them. */
export const channelFieldsOf = (app: AppBuildApp): readonly ChannelField[] => OWN_CHANNELS[app] ?? STUDIO_CHANNELS;

/** Whether the application's channels are saved as one studio pair rather than settings fields. */
export const savesStudioChannels = (app: AppBuildApp): boolean => !OWN_CHANNELS[app];

/**
 * Every field optional — an empty value clears that channel. An empty staging
 * channel sends that platform's staging builds to its production channel.
 */
export const appBuildSettingsSchema = (app: AppBuildApp, messages: AppBuildSettingsMessages) => {
  const channel = z
    .string()
    .trim()
    .refine((v) => v === '' || CHANNEL_ID_RE.test(v), messages.channelFormat);
  return z.object(Object.fromEntries(channelFieldsOf(app).map((field) => [field, channel])));
};

/** Only the application's own channels: saving one app's never touches the other's. */
export type AppBuildSettingsValues = Partial<Record<ChannelField, string>>;

const storedChannel = (app: AppBuildApp, settings: AppBuildSettings, field: ChannelField): string | null => {
  if (field === 'channel' || field === 'staging_channel') {
    return settings.app_channels.find((entry) => entry.app === app)?.[field] ?? null;
  }
  return settings[field];
};

/** What the form opens with, and re-arms to after a save: the channels now stored. */
export const toAppBuildSettingsForm = (app: AppBuildApp, settings: AppBuildSettings): AppBuildSettingsValues =>
  Object.fromEntries(channelFieldsOf(app).map((field) => [field, storedChannel(app, settings, field) ?? '']));
