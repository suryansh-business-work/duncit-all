import type { AppBuildApp, AppBuildPlatform } from '@modules/platform/appBuild/appBuild.model';
import {
  STUDIO_APP_LIST,
  type StudioAppDefinition,
  type StudioAppMode,
  type StudioId,
} from '@modules/platform/appBuild/appRegistry';
import { storePresence } from './installs/storePresence';

/**
 * The five studio apps as the member app, mWeb, the portals and the websites
 * offer them: "Get the Host Studio app". Public — it says no more than the
 * stores themselves do. A store page is given only once a version is live on
 * that store: read from the store, never from what this server last pushed,
 * so nobody is sent to a page that does not open. The store answers are the
 * ones Tech › Installed versions keeps for five minutes, so a busy page does
 * not reach either store more often than that.
 */

export interface StudioAppRow {
  app: AppBuildApp;
  studio: StudioId;
  name: string;
  mode: StudioAppMode | null;
  play_store_url: string | null;
  app_store_url: string | null;
}

/** The app's public store page on one platform, or null while it is not set up or nothing is live there. */
async function liveStoreUrl(app: AppBuildApp, platform: AppBuildPlatform): Promise<string | null> {
  const presence = await storePresence(app, platform);
  // Not set up, unreadable or nothing live: each answers with no live version.
  return presence.live.length > 0 && presence.store_url ? presence.store_url : null;
}

async function studioAppRow(definition: StudioAppDefinition): Promise<StudioAppRow> {
  const [play, appStore] = await Promise.all([liveStoreUrl(definition.app, 'ANDROID'), liveStoreUrl(definition.app, 'IOS')]);
  return {
    app: definition.app,
    studio: definition.studio,
    name: definition.name,
    mode: definition.studioMode,
    play_store_url: play,
    app_store_url: appStore,
  };
}

/** Every studio app, in the registry's order. */
export const studioApps = (): Promise<StudioAppRow[]> => Promise.all(STUDIO_APP_LIST.map(studioAppRow));
