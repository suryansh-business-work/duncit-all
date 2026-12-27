import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { ADS_API_VERSION, DEFAULT_DAILY_CAP, NOT_SET_UP, adsConfig, requireAdsConfig } from '../../boost.config';

jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));

const env = getRuntimeEnvValue as jest.Mock;
const stored = (values: Record<string, string>) => env.mockImplementation((key: string) => Promise.resolve(values[key] ?? ''));
const ENTRY = '6b0bd2a3b4d683873ae56ad8';

const entry = (config: Record<string, unknown> | undefined) => {
  const lean = jest.fn().mockResolvedValue(config === undefined ? null : { config });
  const find = jest.spyOn(EnvEntryModel, 'findOne').mockReturnValue({ select: () => ({ lean }) } as never);
  return find;
};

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
