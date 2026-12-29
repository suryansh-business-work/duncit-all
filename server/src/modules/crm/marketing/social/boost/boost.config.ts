import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { APP_FIELDS, socialEnvKey } from '../social.credentials';

/** Marketing API versions expire about a year after release, so ads are pinned apart from posting. */
export const ADS_API_VERSION = 'v26.0';
/** The most all running boosts may spend a day together, until the team sets its own limit. */
export const DEFAULT_DAILY_CAP = 200;

export interface AdsConfig {
  /** The ad account's number, without the `act_` Meta puts in front of it. */
  adAccountId: string;
  token: string;
  version: string;
  dailyCap: number;
}

type Read = (field: string) => Promise<string>;

/** The Facebook app entry an account was connected through, or the default one. */
async function reader(entryId: string): Promise<Read> {
  if (!entryId || !isValidObjectId(entryId)) return (field) => getRuntimeEnvValue(socialEnvKey('FACEBOOK', field));
  const entry = await EnvEntryModel.findOne({ _id: entryId, category: APP_FIELDS.FACEBOOK.category, is_active: true })
    .select('config')
    .lean();
  const config = (entry?.config ?? {}) as Record<string, unknown>;
  return async (field) => String(config[field] ?? '');
}

async function configFrom(read: Read): Promise<AdsConfig | null> {
  const [account, token, version, cap] = await Promise.all([
    read('ads_account_id'),
    read('ads_access_token'),
    read('ads_api_version'),
    read('ads_daily_budget_cap'),
  ]);
  const adAccountId = account.trim().replace('act_', '');
  if (!adAccountId || !token) return null;
  const dailyCap = Number(cap);
  return {
    adAccountId,
    token,
    version: version || ADS_API_VERSION,
    dailyCap: Number.isFinite(dailyCap) && dailyCap > 0 ? dailyCap : DEFAULT_DAILY_CAP,
  };
}

/** Every active Facebook app entry, the default one first. */
const facebookEntries = () =>
  EnvEntryModel.find({ category: APP_FIELDS.FACEBOOK.category, is_active: true })
    .sort({ is_default: -1, name: 1 })
    .select('name is_default config')
    .lean();

const savedIn = (entry: { config?: unknown }, field: string): string =>
  String(((entry.config ?? {}) as Record<string, unknown>)[field] ?? '');

/** Every ad account saved on any Facebook app, once each. */
export async function configuredAdAccounts(): Promise<AdsConfig[]> {
  const entries = await facebookEntries();
  const configs = await Promise.all(entries.map((entry) => configFrom((field) => Promise.resolve(savedIn(entry, field)))));
  const byAccount = new Map<string, AdsConfig>();
  for (const config of configs) if (config && !byAccount.has(config.adAccountId)) byAccount.set(config.adAccountId, config);
  return [...byAccount.values()];
}

/** Which of the two ads settings each Facebook app holds. Never their values. */
export async function adsAppSettings() {
  const entries = await facebookEntries();
  return entries.map((entry) => ({
    name: String(entry.name ?? ''),
    is_default: Boolean(entry.is_default),
    has_ad_account_id: savedIn(entry, 'ads_account_id') !== '',
    has_ads_token: savedIn(entry, 'ads_access_token') !== '',
  }));
}

/**
 * The ads settings of the app an account was connected through. They are often
 * saved on another Facebook app entry, so when this one has none and exactly one
 * ad account is saved anywhere, that one is it. With several, which account pays
 * is not guessed. Null until an ad account and its token are saved.
 */
export async function adsConfig(entryId = ''): Promise<AdsConfig | null> {
  const own = await configFrom(await reader(entryId));
  if (own) return own;
  const saved = await configuredAdAccounts();
  return saved.length === 1 ? saved[0] : null;
}

export const NOT_SET_UP =
  'Meta ads are not set up. Add the Ad account ID and the Ads access token under Marketing › Settings › Integrations › Facebook app.';

export async function requireAdsConfig(entryId = ''): Promise<AdsConfig> {
  const config = await adsConfig(entryId);
  if (!config) throw new GraphQLError(NOT_SET_UP, { extensions: { code: 'BAD_USER_INPUT' } });
  return config;
}
