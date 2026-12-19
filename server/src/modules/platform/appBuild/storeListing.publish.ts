import { logs } from '@observability/log';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import { acquireReleaseLock, freeReleaseLock } from '@modules/platform/mobileApp/releaseLock';
import type { AppBuildApp, AppBuildPlatform } from './appBuild.model';
import { MOBILE_APPS } from './appRegistry';
import { ascToken, findApp } from './appStoreConnect.gateway';
import { draftAppInfo, openAppStoreVersion } from './ascListing.gateway';
import { appleListingOf, writeAppleAppInfo, writeAppleVersionListing } from './appleListing';
import { commitEdit, discardEdit, openEdit, playAccessToken } from './googlePlay.gateway';
import { applyPlayListing, playListingOf } from './googlePlayListing';
import { requireAscConfig } from './iosSigning.service';
import { requirePlayConfig } from './playRelease.service';
import { badInput } from './releaseGuards';
import { getStoreListing, requireAppleListing, requirePlayListing } from './storeListing.service';

/**
 * Store Listing's "Send to Google Play / the App Store": the saved listing
 * goes to the store now, without a release.
 *
 * Google Play takes the whole listing in one edit, committed at the end, so a
 * failure half-way changes nothing. App Store Connect splits it: name,
 * subtitle, privacy policy and category live on the app-info record, which is
 * editable only while the app has a draft; description, keywords, URLs,
 * screenshots and the review contact live on a version, editable only while
 * one is open. A live app with neither open keeps them for its next release,
 * and the answer says so instead of pretending it was sent.
 */

export interface StoreListingPublish {
  platform: AppBuildPlatform;
  /** Google Play: the listing. App Store: name, subtitle, privacy policy and category. */
  app_details_sent: boolean;
  /** Google Play: the listing. App Store: description, keywords, URLs, screenshots and review contact. */
  version_details_sent: boolean;
}

/**
 * Held while the listing goes out: the same lock a production release takes,
 * because committing one Play edit throws away any other open edit, and a
 * release's listing step would write over this one.
 */
const LOCK_MS = 10 * 60_000;

async function publishToPlay(app: AppBuildApp): Promise<StoreListingPublish> {
  const cfg = await requirePlayConfig(app);
  const listing = playListingOf(requirePlayListing(await getStoreListing(app, 'ANDROID')));
  const token = await playAccessToken(cfg.account);
  const editId = await openEdit(token, cfg.packageName);
  try {
    await applyPlayListing(token, cfg.packageName, editId, listing);
    await commitEdit(token, cfg.packageName, editId);
  } catch (error) {
    await discardEdit(token, cfg.packageName, editId);
    throw error;
  }
  return { platform: 'ANDROID', app_details_sent: true, version_details_sent: true };
}

async function publishToAppStore(app: AppBuildApp): Promise<StoreListingPublish> {
  const { creds, bundleId } = await requireAscConfig(app);
  const doc = requireAppleListing(await getStoreListing(app, 'IOS'), MOBILE_APPS[app].supportsTablet);
  const token = ascToken(creds);
  const ascApp = await findApp(token, bundleId);
  if (!ascApp) throw badInput(`No App Store Connect app uses ${bundleId} yet — create it under Apps → New App first.`);
  const listing = appleListingOf(doc);
  const appInfoId = await draftAppInfo(token, ascApp.id);
  if (appInfoId) await writeAppleAppInfo(token, appInfoId, listing);
  const version = await openAppStoreVersion(token, ascApp.id);
  if (version) await writeAppleVersionListing(token, version, doc, listing);
  return { platform: 'IOS', app_details_sent: appInfoId !== null, version_details_sent: version !== null };
}

const summaryOf = (result: StoreListingPublish): string =>
  result.platform === 'ANDROID'
    ? 'listing sent to Google Play'
    : `app details ${result.app_details_sent ? 'sent' : 'wait for the next version'}; version details ${
        result.version_details_sent ? 'sent' : 'wait for the next version'
      }`;

/** Send one app's saved listing to one store now. Refused while a production release of it is running. */
export async function publishStoreListing(
  app: AppBuildApp,
  platform: AppBuildPlatform,
  by: string
): Promise<StoreListingPublish> {
  const owner = `listing:${by}:${Date.now()}`;
  await acquireReleaseLock(app, platform, owner, LOCK_MS);
  try {
    const result = platform === 'IOS' ? await publishToAppStore(app) : await publishToPlay(app);
    logs.server.warn('appBuild', 'storeListingPublished', { by, app, ...result });
    await recordMobileAudit({ app, platform, action: 'LISTING_PUBLISHED', summary: summaryOf(result), actor: by });
    return result;
  } catch (error) {
    logs.server.error('appBuild', 'storeListingPublish', { error, by, app, platform });
    throw error;
  } finally {
    await freeReleaseLock(app, platform, owner);
  }
}
