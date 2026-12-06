import { pickText, postVendorJson, vendorMessage } from './kycVendor.http';
import {
  KYC_REASON,
  KycVendorError,
  type AadhaarOtpResult,
  type AadhaarVerifyResult,
  type KycVendorAdapter,
  type KycVendorConfig,
  type PanCheckResult,
} from './kycVendor.types';

/**
 * Sandbox.co.in (Quicko) — PAN search and Aadhaar OKYC (OTP).
 *
 * Auth: POST /authenticate with x-api-key + x-api-secret returns
 * `data.access_token`, valid 24 hours, sent RAW in `Authorization` (no Bearer)
 * beside `x-api-key` on every call. PAN uses /kyc/pan/search because it returns
 * the holder's name without asking for it; /kyc/pan/verify would need the
 * birth date and only answers yes/no.
 */

const LABEL = 'Sandbox';
const HOSTS = { test: 'https://test-api.sandbox.co.in', live: 'https://api.sandbox.co.in' };
/** Under Sandbox's 24 hours, so a token is never sent in its last minutes. */
const TOKEN_TTL_MS = 23 * 60 * 60 * 1000;

const tokens = new Map<string, { token: string; expiresAt: number }>();

/** Forget cached tokens (tests, or after the keys change). */
export const clearSandboxTokens = () => tokens.clear();

const hostOf = (cfg: KycVendorConfig) => (cfg.test_mode === 'true' ? HOSTS.test : HOSTS.live);

function credentials(cfg: KycVendorConfig) {
  const apiKey = (cfg.api_key ?? '').trim();
  const apiSecret = (cfg.api_secret ?? '').trim();
  if (!apiKey || !apiSecret) throw new KycVendorError('Sandbox API key and secret are not set in Tech > Environment');
  return { apiKey, apiSecret };
}

async function accessToken(cfg: KycVendorConfig): Promise<string> {
  const { apiKey, apiSecret } = credentials(cfg);
  const cacheKey = `${hostOf(cfg)}|${apiKey}`;
  const cached = tokens.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  const { data } = await postVendorJson(
    LABEL,
    `${hostOf(cfg)}/authenticate`,
    { 'x-api-key': apiKey, 'x-api-secret': apiSecret, 'x-api-version': '1.0' },
    {}
  );
  const token = pickText(data, 'data.access_token') || pickText(data, 'access_token');
  if (!token) throw new KycVendorError(`Sandbox gave no access token: ${vendorMessage(data, 'no reason given')}`);
  tokens.set(cacheKey, { token, expiresAt: Date.now() + TOKEN_TTL_MS });
  return token;
}

async function call(cfg: KycVendorConfig, path: string, body: Record<string, unknown>) {
  const token = await accessToken(cfg);
  const { apiKey } = credentials(cfg);
  return postVendorJson(LABEL, `${hostOf(cfg)}${path}`, { authorization: token, 'x-api-key': apiKey, 'x-api-version': '1.0' }, body);
}

export const sandboxAdapter: KycVendorAdapter = {
  vendor: 'SANDBOX',

  async verifyPan(cfg, input): Promise<PanCheckResult> {
    const { data } = await call(cfg, '/kyc/pan/search', {
      '@entity': 'in.co.sandbox.kyc.pan_search.request',
      pan: input.pan,
      consent: 'Y',
      reason: KYC_REASON,
    });
    if (pickText(data, 'data.status').toLowerCase() !== 'valid') {
      return { outcome: 'INVALID', reason: vendorMessage(data, 'Sandbox found no valid PAN with this number') };
    }
    const registered = pickText(data, 'data.full_name') || pickText(data, 'data.name_pan_card');
    return { outcome: 'VALID', registered_name: registered || null, name_matched: null };
  },

  aadhaarOtp: {
    async request(cfg, aadhaarNumber): Promise<AadhaarOtpResult> {
      const { data } = await call(cfg, '/kyc/aadhaar/okyc/otp', {
        '@entity': 'in.co.sandbox.kyc.aadhaar.okyc.otp.request',
        aadhaar_number: aadhaarNumber,
        consent: 'Y',
        reason: KYC_REASON,
      });
      // An unknown Aadhaar comes back as HTTP 200 with only a message.
      const reference = pickText(data, 'data.reference_id');
      if (!reference) return { outcome: 'INVALID', reason: vendorMessage(data, 'Sandbox could not send an OTP for this Aadhaar') };
      return { outcome: 'SENT', reference_id: reference };
    },

    async verify(cfg, referenceId, otp): Promise<AadhaarVerifyResult> {
      const { data } = await call(cfg, '/kyc/aadhaar/okyc/otp/verify', {
        '@entity': 'in.co.sandbox.kyc.aadhaar.okyc.request',
        reference_id: referenceId,
        otp,
      });
      const name = pickText(data, 'data.name');
      if (pickText(data, 'data.status').toUpperCase() !== 'VALID' || !name) {
        return { outcome: 'WRONG_OTP', reason: vendorMessage(data, 'The OTP is wrong or has expired') };
      }
      return { outcome: 'VALID', registered_name: name };
    },
  },
};

