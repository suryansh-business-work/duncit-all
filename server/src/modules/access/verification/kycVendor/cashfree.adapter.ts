import { randomUUID } from 'node:crypto';
import { pickText, postVendorJson, vendorMessage } from './kycVendor.http';
import { KycVendorError, type KycVendorAdapter, type KycVendorConfig, type PanCheckResult } from './kycVendor.types';

/**
 * Cashfree Secure ID — PAN Lite (POST /pan-lite).
 *
 * Auth: x-client-id + x-client-secret on every call (no token), from an IP
 * whitelisted in Cashfree. PAN Lite needs the holder's name and date of birth
 * and answers `status` VALID/INVALID with `name_match` Y/N and the registered
 * name. Cashfree has discontinued Aadhaar OTP (OKYC), so this adapter has no
 * `aadhaarOtp` and Aadhaar stays a manual review while Cashfree is active.
 */

const LABEL = 'Cashfree';
const HOSTS = { test: 'https://sandbox.cashfree.com/verification', live: 'https://api.cashfree.com/verification' };

const hostOf = (cfg: KycVendorConfig) => (cfg.test_mode === 'true' ? HOSTS.test : HOSTS.live);

/** A date as Cashfree's YYYY-MM-DD, read in UTC so the stored day never shifts. Pure. */
export const cashfreeDob = (dob: Date) => dob.toISOString().slice(0, 10);

/** Y/N into a verdict; anything else (name match not enabled on the account) is no verdict. Pure. */
const yesNo = (value: string): boolean | null => {
  if (value === 'Y') return true;
  if (value === 'N') return false;
  return null;
};

export const cashfreeAdapter: KycVendorAdapter = {
  vendor: 'CASHFREE',

  async verifyPan(cfg, input): Promise<PanCheckResult> {
    const clientId = (cfg.client_id ?? '').trim();
    const clientSecret = (cfg.client_secret ?? '').trim();
    if (!clientId || !clientSecret) throw new KycVendorError('Cashfree client ID and secret are not set in Tech > Environment');
    if (!input.dob) throw new KycVendorError('Cashfree needs a date of birth on the profile to check a PAN');
    if (!input.name.trim()) throw new KycVendorError('Cashfree needs a name on the profile to check a PAN');
    const { data } = await postVendorJson(
      LABEL,
      `${hostOf(cfg)}/pan-lite`,
      { 'x-client-id': clientId, 'x-client-secret': clientSecret },
      { verification_id: randomUUID(), pan: input.pan, name: input.name.trim(), dob: cashfreeDob(input.dob) }
    );
    if (pickText(data, 'status').toUpperCase() !== 'VALID') {
      return { outcome: 'INVALID', reason: vendorMessage(data, 'Cashfree found no valid PAN with this number') };
    }
    return {
      outcome: 'VALID',
      registered_name: pickText(data, 'registered_name') || pickText(data, 'name') || null,
      name_matched: yesNo(pickText(data, 'name_match').toUpperCase()),
    };
  },
};
