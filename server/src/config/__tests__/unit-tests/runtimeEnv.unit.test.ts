import { EnvEntryModel } from '@modules/platform/envEntry/envEntry.model';
import { FALLBACK_CATEGORY_TTL_MS, clearRuntimeEnvCache, getRuntimeEnvValue } from '../../runtimeEnv';

jest.mock('@modules/platform/envEntry/envEntry.model', () => ({
  ...jest.requireActual('@modules/platform/envEntry/envEntry.model'),
  EnvEntryModel: { findOne: jest.fn() },
}));

const findOne = EnvEntryModel.findOne as unknown as jest.Mock;
const stored = (config: Record<string, unknown> | null) => findOne.mockReturnValue({ lean: () => Promise.resolve(config ? { config } : null) });
const KEYS = ['EARNWITH_URL', 'SMTP_HOST', 'IS_DEVELOPMENT_TEST_ONLY'];

beforeEach(() => {
  jest.clearAllMocks();
  clearRuntimeEnvCache();
  for (const key of KEYS) delete process.env[key];
});
afterEach(() => jest.restoreAllMocks());

describe('keys outside the registry', () => {
  it('read process.env, case-insensitively, and answer blank when unset', async () => {
    process.env.IS_DEVELOPMENT_TEST_ONLY = 'true';
    await expect(getRuntimeEnvValue('is_development_test_only')).resolves.toBe('true');
    delete process.env.IS_DEVELOPMENT_TEST_ONLY;
    await expect(getRuntimeEnvValue('IS_DEVELOPMENT_TEST_ONLY')).resolves.toBe('');
    expect(findOne).not.toHaveBeenCalled();
  });
});

describe('Tech-only categories (Email)', () => {
  it('read the default active entry and never fall back to process.env', async () => {
    process.env.SMTP_HOST = 'from-env.example';
    stored({ host: 'smtp.example.com' });
    await expect(getRuntimeEnvValue('SMTP_HOST')).resolves.toBe('smtp.example.com');
    expect(findOne).toHaveBeenCalledWith({ category: 'EMAIL', is_active: true, is_default: true });
    stored({ host: null });
    await expect(getRuntimeEnvValue('SMTP_HOST')).resolves.toBe('');
    stored(null);
    await expect(getRuntimeEnvValue('SMTP_HOST')).resolves.toBe('');
  });

  it('turn a stored number into text', async () => {
    stored({ port: 465 });
    await expect(getRuntimeEnvValue('SMTP_PORT')).resolves.toBe('465');
  });
});

describe('Product Domains (falls back to process.env)', () => {
  it('prefers the Tech portal value', async () => {
    process.env.EARNWITH_URL = 'https://from-env.example';
    stored({ earnwith: 'https://staging.earnwith.duncit.com' });
    await expect(getRuntimeEnvValue('EARNWITH_URL')).resolves.toBe('https://staging.earnwith.duncit.com');
    expect(findOne).toHaveBeenCalledWith({ category: 'PRODUCT_DOMAINS', is_active: true, is_default: true });
  });

  it('falls back to process.env when the field is blank or there is no entry, else answers blank', async () => {
    process.env.EARNWITH_URL = 'https://from-env.example';
    stored({ earnwith: '' });
    await expect(getRuntimeEnvValue('EARNWITH_URL')).resolves.toBe('https://from-env.example');
    clearRuntimeEnvCache();
    stored(null);
    await expect(getRuntimeEnvValue('EARNWITH_URL')).resolves.toBe('https://from-env.example');
    delete process.env.EARNWITH_URL;
    await expect(getRuntimeEnvValue('EARNWITH_URL')).resolves.toBe('');
  });

  it('reads the entry once per window, shared by every key, then again after it', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000);
    stored({ earnwith: 'https://a.example', mweb: 'https://m.example' });
    await getRuntimeEnvValue('EARNWITH_URL');
    await expect(getRuntimeEnvValue('MWEB_BASE_URL')).resolves.toBe('https://m.example');
    expect(findOne).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_000 + FALLBACK_CATEGORY_TTL_MS);
    stored({ earnwith: 'https://b.example' });
    await expect(getRuntimeEnvValue('EARNWITH_URL')).resolves.toBe('https://b.example');
    expect(findOne).toHaveBeenCalledTimes(2);
  });

  it('does not remember a failed read', async () => {
    findOne.mockReturnValueOnce({ lean: () => Promise.reject(new Error('mongo down')) });
    await expect(getRuntimeEnvValue('EARNWITH_URL')).rejects.toThrow('mongo down');
    stored({ earnwith: 'https://back.example' });
    await expect(getRuntimeEnvValue('EARNWITH_URL')).resolves.toBe('https://back.example');
    expect(findOne).toHaveBeenCalledTimes(2);
  });
});
