import { appOf } from '@modules/platform/appBuild/appBuild.apps';
import type { AppBuildApp, AppBuildPlatform, IAppBuild } from '@modules/platform/appBuild/appBuild.model';
import { MOBILE_APPS } from '@modules/platform/appBuild/appRegistry';
import { getStoreListing } from '@modules/platform/appBuild/storeListing.service';
import { latestReleasableBuild } from '@modules/platform/appBuild/storeRelease.service';
import { storePresence } from './installs/storePresence';
import { mobileAppState } from './mobileApp.state';
import type { IMobileDeclarations } from './mobileApp.model';
import type { ReleaseCheck } from './releaseCheck';
import { androidCountriesItem, androidDeclarationItems, readAabFacts } from './storeChecklist.android';
import { customAppItem, iosAscItems } from './storeChecklist.ios';
import { androidListingItems, iosListingItems } from './storeChecklist.listing';

/**
 * The pre-flight check: everything a store wants before a release, as a list
 * of pass / warn / block items, each with the exact fix. One function builds it
 * for the portal's button, the MCP tool and the push itself, so what a person
 * reads is what the server enforces.
 */

export interface StoreChecklist {
  app: AppBuildApp;
  platform: AppBuildPlatform;
  /** The build the checks about the binary were made on; empty when none exists yet. */
  build_no: string;
  version: string;
  items: ReleaseCheck[];
  /** False while any item blocks. */
  can_submit: boolean;
  /** Android only: what a person recorded in the Play Console, since Play has no API for it. */
  declarations: Pick<IMobileDeclarations, 'content_rating_at' | 'data_safety_at' | 'ad_id'> | null;
}

/** The parts of a build the checks read. */
export type ChecklistBuild = Pick<IAppBuild, 'app' | 'platform' | 'build_no' | 'version' | 'artifacts'>;

/** The newest releasable build of the platform, or undefined while there is none. */
async function newestBuild(app: AppBuildApp, platform: AppBuildPlatform): Promise<ChecklistBuild | undefined> {
  try {
    return await latestReleasableBuild(app, platform === 'IOS' ? 'APP_STORE' : 'GOOGLE_PLAY');
  } catch {
    return undefined;
  }
}

async function iosItems(app: AppBuildApp, build: ChecklistBuild | undefined): Promise<ReleaseCheck[]> {
  const [listing, state] = await Promise.all([getStoreListing(app, 'IOS'), mobileAppState(app, 'IOS')]);
  return [...iosListingItems(listing, MOBILE_APPS[app].supportsTablet), ...(await iosAscItems(app, build, state.availability)), ...customAppItem(app, state)];
}

async function androidItems(app: AppBuildApp, build: ChecklistBuild | undefined): Promise<{ items: ReleaseCheck[]; declared: StoreChecklist['declarations'] }> {
  const state = await mobileAppState(app, 'ANDROID');
  const [listing, presence, facts, countries] = await Promise.all([
    getStoreListing(app, 'ANDROID'),
    storePresence(app, 'ANDROID'),
    readAabFacts(build),
    androidCountriesItem(app, state.availability),
  ]);
  const { content_rating_at, data_safety_at, ad_id } = state.declarations;
  const declared = { content_rating_at, data_safety_at, ad_id };
  const items = [...androidListingItems(listing), ...androidDeclarationItems(declared, presence.live.length > 0, facts), countries];
  return { items, declared };
}

/** The items for one app and platform, checked against one build (the newest releasable one when none is given). */
export async function checklistFor(app: AppBuildApp, platform: AppBuildPlatform, given?: ChecklistBuild) {
  const build = given ?? (await newestBuild(app, platform));
  const result = platform === 'IOS' ? { items: await iosItems(app, build), declared: null } : await androidItems(app, build);
  return { build, ...result };
}

export async function storeChecklist(app: AppBuildApp, platform: AppBuildPlatform): Promise<StoreChecklist> {
  const { build, items, declared } = await checklistFor(app, platform);
  return {
    app,
    platform,
    build_no: build?.build_no ?? '',
    version: build?.version ?? '',
    items,
    can_submit: items.every((item) => item.status !== 'BLOCK'),
    declarations: declared,
  };
}

/** The items a production push is refused on. Private distribution has its own check, so it is left out here. */
export async function checklistPolicyItems(build: ChecklistBuild): Promise<ReleaseCheck[]> {
  const { items } = await checklistFor(appOf(build.app), build.platform, build);
  return items.filter((item) => item.key !== 'ios_custom_app');
}
