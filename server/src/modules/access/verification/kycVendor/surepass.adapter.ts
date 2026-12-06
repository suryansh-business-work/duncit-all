import { trimTrailingSlash } from '@utils/url';
import { pick, pickText, postVendorJson, vendorMessage, type VendorAnswer } from './kycVendor.http';
import {
  KycVendorError,
  type AadhaarOtpResult,
  type AadhaarVerifyResult,
  type KycVendorAdapter,
  type KycVendorConfig,
  type PanCheckResult,
} from './kycVendor.types';

/**
 * Surepass KYC API v1 — PAN (POST /pan/pan) and Aadhaar OTP
 * (POST /aadhaar-v2/generate-otp, then /aadhaar-v2/submit-otp).
 *
 * Auth: `Authorization: Bearer <token>`. Every answer carries `success` and
 * `data`; PAN returns `data.full_name`, the OTP step `data.client_id`, which the
 * submit step sends back. Surepass's reference docs sit behind its console
 * login, so these paths follow its long-standing v1 API: try them with the free
 * sandbox token (test mode) first, and point `api_url` elsewhere if Surepass
 * serves the account from another host.
 */

const LABEL = 'Surepass';
const HOSTS = { test: 'https://sandbox.surepass.io', live: 'https://kyc-api.surepass.io' };

/** The API root: the override when set (https only), else the test or live host; always ending in /api/v1. Pure. */
export function surepassBase(cfg: KycVendorConfig): string {
  const override = trimTrailingSlash((cfg.api_url ?? '').trim());
  if (override && !override.startsWith('https://')) throw new KycVendorError('The Surepass API URL must start with https://');
  const host = override || (cfg.test_mode === 'true' ? HOSTS.test : HOSTS.live);
  return host.endsWith('/api/v1') ? host : `${host}/api/v1`;
}

async function call(cfg: KycVendorConfig, path: string, body: Record<string, unknown>) {
  const token = (cfg.api_token ?? '').trim();
  if (!token) throw new KycVendorError('Surepass API token is not set in Tech > Environment');
  return postVendorJson(LABEL, `${surepassBase(cfg)}${path}`, { authorization: `Bearer ${token}` }, body);
}

/** Surepass's own success flag together with a 2xx status. Pure. */
const succeeded = ({ status, data }: VendorAnswer) => status < 300 && pick(data, 'success') === true;

export const surepassAdapter: KycVendorAdapter = {
  vendor: 'SUREPASS',

  async verifyPan(cfg, input): Promise<PanCheckResult> {
    const answer = await call(cfg, '/pan/pan', { id_number: input.pan });
    if (!succeeded(answer)) return { outcome: 'INVALID', reason: vendorMessage(answer.data, 'Surepass found no valid PAN with this number') };
    return { outcome: 'VALID', registered_name: pickText(answer.data, 'data.full_name') || null, name_matched: null };
  },

  aadhaarOtp: {
    async request(cfg, aadhaarNumber): Promise<AadhaarOtpResult> {
      const answer = await call(cfg, '/aadhaar-v2/generate-otp', { id_number: aadhaarNumber });
      const reference = pickText(answer.data, 'data.client_id');
      if (!succeeded(answer) || !reference) {
        return { outcome: 'INVALID', reason: vendorMessage(answer.data, 'Surepass could not send an OTP for this Aadhaar') };
      }
      return { outcome: 'SENT', reference_id: reference };
    },

    async verify(cfg, referenceId, otp): Promise<AadhaarVerifyResult> {
      const answer = await call(cfg, '/aadhaar-v2/submit-otp', { client_id: referenceId, otp });
      const name = pickText(answer.data, 'data.full_name');
      if (!succeeded(answer) || !name) return { outcome: 'WRONG_OTP', reason: vendorMessage(answer.data, 'The OTP is wrong or has expired') };
      return { outcome: 'VALID', registered_name: name };
    },
  },
};
