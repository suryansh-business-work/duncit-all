import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import type { AppBuildApp } from './appBuild.model';
import { APP_CHANNEL_CONFIGS } from './appBuild.apps';

/**
 * Each app's own build channels, as one list: every app but the member app
 * (which announces per platform) has a production and a staging channel on the
 * default SLACK env entry. Venue Studio's and Duncit CRM's entries read and
 * write the very fields venue_channel and crm_channel do, so the older settings
 * fields and this list can never disagree.
 */

export interface AppChannels {
  app: AppBuildApp;
  /** Where its production builds and store releases are announced. Null falls back to the member app's builds channel. */
  channel: string | null;
  /** Where its staging builds are announced. Null falls back to its production channel. */
  staging_channel: string | null;
}

export interface AppChannelsInput {
  app: AppBuildApp;
  channel?: string | null;
  staging_channel?: string | null;
}

const trimmed = (value: string | null | undefined): string => String(value ?? '').trim();

/** Every app with channels of its own, in the registry's order, with what is chosen for each. */
export function appChannels(): Promise<AppChannels[]> {
  return Promise.all(
    APP_CHANNEL_CONFIGS.map(async ({ app, keys }) => ({
      app,
      channel: trimmed(await getRuntimeEnvValue(keys.PRODUCTION)) || null,
      staging_channel: trimmed(await getRuntimeEnvValue(keys.STAGING)) || null,
    }))
  );
}

/**
 * The SLACK entry fields one app's pair is saved in, as a `$set`. A side left
 * out stays as it is; an empty one clears it. Refused for the member app,
 * whose channels are android_channel and ios_channel.
 */
export function appChannelsSet(input: AppChannelsInput): Record<string, string> {
  const config = APP_CHANNEL_CONFIGS.find((candidate) => candidate.app === input.app);
  if (!config) {
    throw new GraphQLError('The member app announces per platform: set android_channel and ios_channel instead.', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  const set: Record<string, string> = {};
  if (input.channel !== undefined) set[config.fields.PRODUCTION] = trimmed(input.channel);
  if (input.staging_channel !== undefined) set[config.fields.STAGING] = trimmed(input.staging_channel);
  return set;
}
