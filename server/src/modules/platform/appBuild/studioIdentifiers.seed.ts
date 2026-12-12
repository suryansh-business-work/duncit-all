import { clearRuntimeEnvCache } from '@config/runtimeEnv';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { ENV_KEY_MAP } from '@modules/platform/envEntry/envEntry.fields';
import type { AppBuildPlatform } from './appBuild.model';
import { MOBILE_APP_LIST, STUDIO_APP_LIST, type StudioId } from './appRegistry';

/**
 * Each studio app's store identity: its Google Play package and its App Store
 * bundle ID, which are the same string. The builds take it from
 * app/studio-app/variants.js (`storeId`); the server cannot read that file in
 * its own image, so it is written here once more and a test keeps the two
 * equal.
 */
export const STUDIO_STORE_IDS: Record<StudioId, string> = {
  venue: 'com.duncit.venuestudio',
  host: 'com.duncit.hoststudio',
  club: 'com.duncit.clubstudio',
  brand: 'com.duncit.brandstudio',
  gig: 'com.duncit.gigjobs',
};

const PLATFORMS: readonly AppBuildPlatform[] = ['ANDROID', 'IOS'];

/** What happened to one identifier key: written, already set, used by another app, or no default entry to write into. */
export type StudioIdentifierOutcome = 'filled' | 'kept' | 'taken' | 'noEntry';

export type StudioIdentifierFill = Record<StudioIdentifierOutcome, string[]>;

const BLANK = /^\s*$/;

const isBlank = (value: unknown): boolean => value === undefined || value === null || BLANK.test(String(value));

/** The entry fields that hold another app's identifier on this platform. */
const otherIdentifierFields = (envKey: string, platform: AppBuildPlatform): string[] =>
  MOBILE_APP_LIST.map((definition) => definition.identifierKey[platform])
    .filter((key) => key !== envKey)
    .map((key) => ENV_KEY_MAP[key].field);

async function fillOne(envKey: string, platform: AppBuildPlatform, value: string): Promise<StudioIdentifierOutcome> {
  const { category, field } = ENV_KEY_MAP[envKey];
  const entry = await EnvEntryModel.findOne({ category, is_active: true, is_default: true }).lean();
  if (!entry) return 'noEntry';
  const config = (entry.config ?? {}) as Record<string, unknown>;
  if (!isBlank(config[field])) return 'kept';
  if (otherIdentifierFields(envKey, platform).some((other) => config[other] === value)) return 'taken';
  // Only while still blank, so a value typed in the Tech portal meanwhile is never overwritten.
  const path = `config.${field}`;
  const written = await EnvEntryModel.updateOne({ _id: entry._id, [path]: { $in: [null, BLANK] } }, { $set: { [path]: value } });
  return written.modifiedCount > 0 ? 'filled' : 'kept';
}

/**
 * Puts each studio app's package name and bundle ID into the Tech portal's
 * default Google Play and App Store Connect entries of THIS server's database,
 * so every environment has them without a .env file or a hand edit. Fill-only:
 * a value already set (by hand or by an earlier boot) is never changed, and an
 * identifier another app already uses is left for a person to sort out.
 */
export async function fillStudioIdentifiers(): Promise<StudioIdentifierFill> {
  const result: StudioIdentifierFill = { filled: [], kept: [], taken: [], noEntry: [] };
  for (const definition of STUDIO_APP_LIST) {
    for (const platform of PLATFORMS) {
      const envKey = definition.identifierKey[platform];
      result[await fillOne(envKey, platform, STUDIO_STORE_IDS[definition.studio])].push(envKey);
    }
  }
  if (result.filled.length > 0) clearRuntimeEnvCache();
  return result;
}
