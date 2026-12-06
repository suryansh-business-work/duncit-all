import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { cashfreeAdapter } from './cashfree.adapter';
import { sandboxAdapter } from './sandbox.adapter';
import { surepassAdapter } from './surepass.adapter';
import { KYC_VENDORS, type KycVendor, type KycVendorAdapter, type KycVendorConfig } from './kycVendor.types';

/**
 * Where each vendor's integration and keys live. The keys are Tech portal
 * values (Tech > Environment > KYC verification), never `.env`, so turning a
 * vendor on needs no deploy.
 */

export const KYC_ADAPTERS: Record<KycVendor, KycVendorAdapter> = {
  SANDBOX: sandboxAdapter,
  CASHFREE: cashfreeAdapter,
  SUREPASS: surepassAdapter,
};

/** Each vendor's config field → its registry env key. `required` are the ones a call cannot go without. */
const FIELDS: Record<KycVendor, { field: string; key: string; required: boolean }[]> = {
  SANDBOX: [
    { field: 'api_key', key: 'KYC_SANDBOX_API_KEY', required: true },
    { field: 'api_secret', key: 'KYC_SANDBOX_API_SECRET', required: true },
    { field: 'test_mode', key: 'KYC_SANDBOX_TEST_MODE', required: false },
  ],
  CASHFREE: [
    { field: 'client_id', key: 'KYC_CASHFREE_CLIENT_ID', required: true },
    { field: 'client_secret', key: 'KYC_CASHFREE_CLIENT_SECRET', required: true },
    { field: 'test_mode', key: 'KYC_CASHFREE_TEST_MODE', required: false },
  ],
  SUREPASS: [
    { field: 'api_token', key: 'KYC_SUREPASS_API_TOKEN', required: true },
    { field: 'test_mode', key: 'KYC_SUREPASS_TEST_MODE', required: false },
    { field: 'api_url', key: 'KYC_SUREPASS_API_URL', required: false },
  ],
};

// Literal calls, so the env-registry audit can see which file reads each key.
const READERS: Record<string, () => Promise<string>> = {
  KYC_SANDBOX_API_KEY: () => getRuntimeEnvValue('KYC_SANDBOX_API_KEY'),
  KYC_SANDBOX_API_SECRET: () => getRuntimeEnvValue('KYC_SANDBOX_API_SECRET'),
  KYC_SANDBOX_TEST_MODE: () => getRuntimeEnvValue('KYC_SANDBOX_TEST_MODE'),
  KYC_CASHFREE_CLIENT_ID: () => getRuntimeEnvValue('KYC_CASHFREE_CLIENT_ID'),
  KYC_CASHFREE_CLIENT_SECRET: () => getRuntimeEnvValue('KYC_CASHFREE_CLIENT_SECRET'),
  KYC_CASHFREE_TEST_MODE: () => getRuntimeEnvValue('KYC_CASHFREE_TEST_MODE'),
  KYC_SUREPASS_API_TOKEN: () => getRuntimeEnvValue('KYC_SUREPASS_API_TOKEN'),
  KYC_SUREPASS_TEST_MODE: () => getRuntimeEnvValue('KYC_SUREPASS_TEST_MODE'),
  KYC_SUREPASS_API_URL: () => getRuntimeEnvValue('KYC_SUREPASS_API_URL'),
};

/** One vendor's config as its adapter reads it; `test_mode` is always 'true' or 'false'. */
export async function kycVendorConfig(vendor: KycVendor): Promise<KycVendorConfig> {
  const fields = FIELDS[vendor];
  const values = await Promise.all(fields.map(({ key }) => READERS[key]()));
  const cfg: Record<string, string> = {};
  fields.forEach(({ field }, index) => {
    cfg[field] = values[index].trim();
  });
  return { ...cfg, test_mode: cfg.test_mode === 'true' ? 'true' : 'false' };
}

/** What Settings shows per vendor: are its required keys set, is it in test mode. Never a key's value. */
export async function kycVendorStatuses(): Promise<{ vendor: KycVendor; configured: boolean; test_mode: boolean; aadhaar_otp: boolean }[]> {
  return Promise.all(
    KYC_VENDORS.map(async (vendor) => {
      const cfg = await kycVendorConfig(vendor);
      return {
        vendor,
        configured: FIELDS[vendor].filter((f) => f.required).every((f) => Boolean(cfg[f.field])),
        test_mode: cfg.test_mode === 'true',
        aadhaar_otp: Boolean(KYC_ADAPTERS[vendor].aadhaarOtp),
      };
    })
  );
}
