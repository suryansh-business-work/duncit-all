import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import {
  ADS_API_VERSION,
  DEFAULT_DAILY_CAP,
  NOT_SET_UP,
  adsAppSettings,
  adsConfig,
  configuredAdAccounts,
  requireAdsConfig,
} from '../../boost.config';

jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

const env = getRuntimeEnvValue as jest.Mock;
const stored = (values: Record<string, string>) => env.mockImplementation((key: string) => Promise.resolve(values[key] ?? ''));
const ENTRY = '6b0bd2a3b4d683873ae56ad8';

const entry = (config: Record<string, unknown> | undefined) => {
  const lean = jest.fn().mockResolvedValue(config === undefined ? null : { config });
  const find = jest.spyOn(EnvEntryModel, 'findOne').mockReturnValue({ select: () => ({ lean }) } as never);
  return find;
};

/** Every active Facebook app entry, as the database returns them. */
const saved = (entries: { name?: string; is_default?: boolean; config?: Record<string, unknown> }[]) => {
  const lean = jest.fn().mockResolvedValue(entries);
  const sort = jest.fn(() => ({ select: () => ({ lean }) }));
  jest.spyOn(EnvEntryModel, 'find').mockReturnValue({ sort } as never);
  return sort;
};

beforeEach(() => saved([]));
afterEach(() => jest.restoreAllMocks());

it('reads the default entry, trimming act_ and filling the version and limit', async () => {
  stored({ SOCIAL_FACEBOOK_ADS_ACCOUNT_ID: ' act_123 ', SOCIAL_FACEBOOK_ADS_ACCESS_TOKEN: 'tok' });
  await expect(adsConfig()).resolves.toEqual({ adAccountId: '123', token: 'tok', version: ADS_API_VERSION, dailyCap: DEFAULT_DAILY_CAP });
});

it('takes the team’s own version and limit, and ignores a limit that is not above zero', async () => {
  const base = { SOCIAL_FACEBOOK_ADS_ACCOUNT_ID: '1', SOCIAL_FACEBOOK_ADS_ACCESS_TOKEN: 'tok', SOCIAL_FACEBOOK_ADS_API_VERSION: 'v27.0' };
  stored({ ...base, SOCIAL_FACEBOOK_ADS_DAILY_BUDGET_CAP: '500' });
  await expect(adsConfig('not-an-id')).resolves.toMatchObject({ version: 'v27.0', dailyCap: 500 });
  stored({ ...base, SOCIAL_FACEBOOK_ADS_DAILY_BUDGET_CAP: '-5' });
  await expect(adsConfig()).resolves.toMatchObject({ dailyCap: DEFAULT_DAILY_CAP });
});

it('is not set up without both the account and the token', async () => {
  stored({ SOCIAL_FACEBOOK_ADS_ACCOUNT_ID: '123' });
  await expect(adsConfig()).resolves.toBeNull();
  stored({ SOCIAL_FACEBOOK_ADS_ACCESS_TOKEN: 'tok' });
  await expect(adsConfig()).resolves.toBeNull();
  await expect(requireAdsConfig()).rejects.toThrow(NOT_SET_UP);
});

it('reads the entry the account was connected through', async () => {
  const find = entry({ ads_account_id: '9', ads_access_token: 'own' });
  await expect(requireAdsConfig(ENTRY)).resolves.toMatchObject({ adAccountId: '9', token: 'own' });
  expect(find).toHaveBeenCalledWith({ _id: ENTRY, category: 'SOCIAL_FACEBOOK', is_active: true });
  expect(env).not.toHaveBeenCalled();
});

it('is not set up when that entry is gone or has no settings', async () => {
  entry(undefined);
  await expect(adsConfig(ENTRY)).resolves.toBeNull();
});

it('uses the one ad account saved on another Facebook app when the asked one has none', async () => {
  stored({});
  const sort = saved([{ config: { ads_account_id: 'act_7', ads_access_token: 'other' } }, { config: undefined }]);
  await expect(adsConfig()).resolves.toMatchObject({ adAccountId: '7', token: 'other' });
  entry({});
  await expect(adsConfig(ENTRY)).resolves.toMatchObject({ adAccountId: '7' });
  expect(sort).toHaveBeenCalledWith({ is_default: -1, name: 1 });
});

it('does not guess which account pays when several are saved', async () => {
  stored({});
  saved([
    { config: { ads_account_id: '7', ads_access_token: 'a' } },
    { config: { ads_account_id: 'act_7', ads_access_token: 'b' } },
    { config: { ads_account_id: '8', ads_access_token: 'c' } },
  ]);
  await expect(adsConfig()).resolves.toBeNull();
  // The same account saved twice is one account, read with the first entry’s token.
  await expect(configuredAdAccounts()).resolves.toEqual([
    expect.objectContaining({ adAccountId: '7', token: 'a' }),
    expect.objectContaining({ adAccountId: '8', token: 'c' }),
  ]);
});

it('reports which settings each app holds without their values', async () => {
  saved([{ name: 'Main', is_default: true, config: { ads_account_id: '7', ads_access_token: 'secret' } }, {}]);
  await expect(adsAppSettings()).resolves.toEqual([
    { name: 'Main', is_default: true, has_ad_account_id: true, has_ads_token: true },
    { name: '', is_default: false, has_ad_account_id: false, has_ads_token: false },
  ]);
});
