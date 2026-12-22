import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { logs } from '@observability/log';
import { recordMobileAudit } from '@modules/platform/mobileApp/mobileApp.audit';
import { uploadToImagekit } from '@modules/platform/upload/upload.service';
import type { AppBuildApp, AppBuildPlatform } from './appBuild.model';
import { getStoreListing, updateStoreListing } from './storeListing.service';
import { publishStoreListing, type StoreListingPublish } from './storeListing.publish';

/**
 * "Sync store assets": the icons, feature graphics and screenshots that live in
 * the repository (app/<app>/store/…) go to the Duncit CDN, into the app's Store
 * Listing, and from there to Google Play and App Store Connect through the same
 * publish the listing's own button uses.
 *
 * Only what is really in the folder is sent. A missing set is reported as
 * missing, and nothing stands in for it: no generated, resized or borrowed
 * image is ever uploaded as a screenshot. A set that is already in the listing
 * is recognised by a hash of its files, written into the uploaded file's name,
 * so pressing the button twice uploads nothing twice.
 */

export type AssetStatus = 'READY' | 'UPLOADED' | 'SYNCED' | 'MISSING';
export type AssetField =
  | 'android_icon'
  | 'android_feature_graphic'
  | 'android_phone_screenshots'
  | 'android_tablet_10_screenshots'
  | 'iphone_screenshots'
  | 'ipad_screenshots';

interface AssetSet {
  field: AssetField;
  label: string;
  /** A file (single image) or a folder of images, relative to the app's store folder; the first that exists wins. */
  from: string[];
  single: boolean;
  /** Where in the listing the set is kept. */
  platform: AppBuildPlatform;
}

const SETS: AssetSet[] = [
  { field: 'android_icon', label: 'App icon (512×512)', from: ['icon-512.png'], single: true, platform: 'ANDROID' },
  { field: 'android_feature_graphic', label: 'Feature graphic (1024×500)', from: ['feature-graphic.png'], single: true, platform: 'ANDROID' },
  { field: 'android_phone_screenshots', label: 'Phone screenshots', from: ['screenshots/play-phone'], single: false, platform: 'ANDROID' },
  { field: 'android_tablet_10_screenshots', label: '10-inch tablet screenshots', from: ['screenshots/play-tablet'], single: false, platform: 'ANDROID' },
  { field: 'iphone_screenshots', label: 'iPhone screenshots', from: ['screenshots/ios-6.9', 'screenshots/ios-6.5'], single: false, platform: 'IOS' },
  { field: 'ipad_screenshots', label: 'iPad screenshots', from: ['screenshots/ipad-13'], single: false, platform: 'IOS' },
];

/** Where each application keeps its store images, relative to the repository root. */
const FOLDER_OF: Record<AppBuildApp, string> = {
  DUNCIT: 'app/mobile-app/store',
  CRM: 'app/crm-app/store',
  VENUE: 'app/studio-app/store/venue',
  HOST: 'app/studio-app/store/host',
  CLUB: 'app/studio-app/store/club',
  BRAND: 'app/studio-app/store/brand',
  GIG: 'app/studio-app/store/gig',
};

const IMAGE_RE = /\.(png|jpe?g)$/i;
const MAX_FILES = 10;
const HASH_LENGTH = 10;

/** The repository root, from the server's working directory (server/ in development, /app/server in the image). */
const repoRoot = (): string => path.resolve(process.cwd(), '..');

export interface AssetItem {
  field: AssetField;
  label: string;
  status: AssetStatus;
  /** Files found in the repository. */
  count: number;
  detail: string;
}

interface Planned extends AssetItem {
  set: AssetSet;
  files: LocalFile[];
}

interface LocalFile {
  file: string;
  name: string;
  hash: string;
}

async function filesOf(set: AssetSet, base: string): Promise<{ files: LocalFile[]; where: string }> {
  for (const candidate of set.from) {
    const target = path.join(base, candidate);
    const stat = await fs.promises.stat(target).catch(() => null);
    if (!stat) continue;
    const names = stat.isDirectory() ? (await fs.promises.readdir(target)).filter((n) => IMAGE_RE.test(n)).sort() : [path.basename(target)];
    const dir = stat.isDirectory() ? target : path.dirname(target);
    const files = await Promise.all(
      names.map(async (name) => {
        const file = path.join(dir, name);
        return { file, name, hash: createHash('sha256').update(await fs.promises.readFile(file)).digest('hex').slice(0, HASH_LENGTH) };
      })
    );
    if (files.length > 0) return { files, where: candidate };
  }
  return { files: [], where: '' };
}

/** A file's name in the CDN carries its hash, so "already there" is a look at the saved URLs. */
const markedName = (name: string, hash: string): string => name.replace(/(\.[^.]+)$/, `-${hash}$1`);

const urlsOf = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map(String);
  return value ? [String(value)] : [];
};

const alreadyThere = (urls: string[], files: LocalFile[]): boolean =>
  urls.length === files.length && files.every((f) => urls.some((url) => url.includes(`-${f.hash}`)));

async function planSet(set: AssetSet, base: string, folder: string, saved: Record<string, unknown>): Promise<Planned> {
  const { files, where } = await filesOf(set, base);
  if (files.length === 0) {
    return { set, field: set.field, label: set.label, status: 'MISSING', count: 0, detail: `Nothing in ${folder}/${set.from[0]}. Real images are needed.`, files };
  }
  const synced = alreadyThere(urlsOf(saved[set.field]), files);
  return {
    set,
    field: set.field,
    label: set.label,
    status: synced ? 'SYNCED' : 'READY',
    count: files.length,
    detail: synced ? 'Already in the Store Listing.' : `${files.length} file(s) from ${where}.`,
    files,
  };
}

async function plan(app: AppBuildApp, platform: AppBuildPlatform) {
  const folder = FOLDER_OF[app];
  const base = path.join(repoRoot(), folder);
  const saved = (await getStoreListing(app, platform)) as unknown as Record<string, unknown>;
  const sets = SETS.filter((set) => set.platform === platform);
  return Promise.all(sets.map((set) => planSet(set, base, folder, saved)));
}

const itemOf = ({ field, label, status, count, detail }: Planned): AssetItem => ({ field, label, status, count, detail });

/** What is in the repository for this app and store, and what the Store Listing already holds. Reads only. */
export async function storeAssetPlan(app: AppBuildApp, platform: AppBuildPlatform): Promise<AssetItem[]> {
  return (await plan(app, platform)).map(itemOf);
}

export interface AssetSync {
  app: AppBuildApp;
  platform: AppBuildPlatform;
  items: AssetItem[];
  /** The Store Listing was sent to the store. False when the caller asked only for the upload, or the store refused. */
  sent: boolean;
  app_details_sent: boolean;
  version_details_sent: boolean;
  /** Why the store did not take the listing, in the store's words; empty otherwise. */
  send_error: string;
}

async function uploadSet(app: AppBuildApp, platform: AppBuildPlatform, set: AssetSet, files: LocalFile[]): Promise<string[]> {
  const urls: string[] = [];
  for (const f of files.slice(0, set.single ? 1 : MAX_FILES)) {
    const uploaded = await uploadToImagekit({
      fileBytes: await fs.promises.readFile(f.file),
      fileName: markedName(`${app.toLowerCase()}-${platform.toLowerCase()}-${set.field}-${f.name}`, f.hash),
      folder: 'store-listing',
      tags: ['store-listing', app.toLowerCase()],
    });
    urls.push(uploaded.url);
  }
  return urls;
}

async function pushToStore(app: AppBuildApp, platform: AppBuildPlatform, by: string): Promise<{ result: StoreListingPublish | null; error: string }> {
  try {
    return { result: await publishStoreListing(app, platform, by), error: '' };
  } catch (err) {
    return { result: null, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Upload what is new, save it in the Store Listing, and (unless `send` is
 * false) send the listing to the store. A store that refuses the listing —
 * because text is still empty, say — does not undo the upload: the answer
 * carries the store's reason and the images stay saved.
 */
export async function syncStoreAssets(app: AppBuildApp, platform: AppBuildPlatform, send: boolean, by: string): Promise<AssetSync> {
  const planned = await plan(app, platform);
  const changes: Record<string, string | string[]> = {};
  const items: AssetItem[] = [];
  for (const entry of planned) {
    if (entry.status === 'READY') {
      const { set } = entry;
      const urls = await uploadSet(app, platform, set, entry.files);
      changes[set.field] = set.single ? urls[0] : urls;
      items.push({ ...itemOf(entry), status: 'UPLOADED', detail: `${urls.length} image(s) uploaded.` });
    } else {
      items.push(itemOf(entry));
    }
  }
  if (Object.keys(changes).length > 0) await updateStoreListing(changes, by, app, platform);
  const pushed = send ? await pushToStore(app, platform, by) : { result: null, error: '' };
  const uploaded = items.filter((item) => item.status === 'UPLOADED').length;
  const missing = items.filter((item) => item.status === 'MISSING').map((item) => item.field);
  logs.server.warn('appBuild', 'storeAssetsSynced', { by, app, platform, uploaded, missing: missing.length });
  await recordMobileAudit({
    app,
    platform,
    action: 'ASSETS_SYNCED',
    summary: `${uploaded} set(s) uploaded, ${missing.length} missing${pushed.result ? ', listing sent' : ''}${pushed.error ? ', store refused' : ''}`,
    actor: by,
  });
  return {
    app,
    platform,
    items,
    sent: pushed.result !== null,
    app_details_sent: pushed.result?.app_details_sent ?? false,
    version_details_sent: pushed.result?.version_details_sent ?? false,
    send_error: pushed.error,
  };
}
