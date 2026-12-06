import { GraphQLError } from 'graphql';
import { AppSettingsModel } from '@modules/platform/settings/settings.model';
import { BANK_VERIFICATION_DAILY_ATTEMPTS_RANGE, cleanBankVerificationDailyAttempts } from '@modules/platform/settings/settings.service';
import { kycVendorStatuses } from './kycVendor/kycVendor.config';
import { isKycVendor, KYC_VENDOR_MODES, type KycVendor, type KycVendorMode } from './kycVendor/kycVendor.types';
import { logVerification } from './verificationLog.service';

/**
 * Onboarding > Verification > Settings: which outside vendor (if any) checks
 * PAN and Aadhaar, and the two daily caps. Stored on the AppSettings singleton,
 * but read and written only here, so one rule set guards them for the portal,
 * the CRM app and the MCP tools alike.
 *
 * One `kyc_vendor` value is what makes "only one vendor at a time" hold: there
 * is no per-vendor switch that two admins could both turn on.
 */

const SINGLETON = { singleton_key: 'app' };
const FIELDS = 'kyc_vendor kyc_vendor_daily_attempts bank_verification_daily_attempts updated_at';

/** A stored mode as one of the known modes; anything else is NONE (manual review). Pure. */
export const cleanKycVendorMode = (value: unknown): KycVendorMode =>
  (KYC_VENDOR_MODES as readonly unknown[]).includes(value) ? (value as KycVendorMode) : 'NONE';

type StoredSettings = {
  kyc_vendor?: unknown;
  kyc_vendor_daily_attempts?: unknown;
  bank_verification_daily_attempts?: unknown;
  updated_at?: Date | null;
} | null;

const readStored = () => AppSettingsModel.findOne(SINGLETON).select(FIELDS).lean<StoredSettings>();

/** The vendor PAN and Aadhaar checks go to now, or null for a manual review. */
export async function activeKycVendor(): Promise<KycVendor | null> {
  const mode = cleanKycVendorMode((await readStored())?.kyc_vendor);
  return isKycVendor(mode) ? mode : null;
}

/** Vendor KYC calls one person may start in 24 hours. Same bounds and default as the bank cap. */
export async function kycVendorDailyAttempts(): Promise<number> {
  return cleanBankVerificationDailyAttempts((await readStored())?.kyc_vendor_daily_attempts);
}

export async function getVerificationSettings() {
  const [stored, vendors] = await Promise.all([readStored(), kycVendorStatuses()]);
  return {
    kyc_vendor: cleanKycVendorMode(stored?.kyc_vendor),
    kyc_vendor_daily_attempts: cleanBankVerificationDailyAttempts(stored?.kyc_vendor_daily_attempts),
    bank_verification_daily_attempts: cleanBankVerificationDailyAttempts(stored?.bank_verification_daily_attempts),
    vendors,
    updated_at: stored?.updated_at ? stored.updated_at.toISOString() : null,
  };
}

export interface VerificationSettingsInput {
  kyc_vendor?: string | null;
  kyc_vendor_daily_attempts?: number | null;
  bank_verification_daily_attempts?: number | null;
}

const badInput = (message: string, field: string) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });

/** A cap the person typed: a whole number in range, or a refusal naming the field. Never quietly clamped. */
function cap(value: number | null | undefined, field: string): number | undefined {
  if (value === null || value === undefined) return undefined;
  const { min, max } = BANK_VERIFICATION_DAILY_ATTEMPTS_RANGE;
  if (!Number.isInteger(value) || value < min || value > max) throw badInput(`Enter a whole number from ${min} to ${max}.`, field);
  return value;
}

async function vendorChoice(value: string | null | undefined): Promise<KycVendorMode | undefined> {
  if (value === null || value === undefined) return undefined;
  if (!(KYC_VENDOR_MODES as readonly string[]).includes(value)) {
    throw badInput(`Choose one of ${KYC_VENDOR_MODES.join(', ')}.`, 'kyc_vendor');
  }
  const mode = value as KycVendorMode;
  if (isKycVendor(mode)) {
    const configured = (await kycVendorStatuses()).some((s) => s.vendor === mode && s.configured);
    if (!configured) {
      throw badInput(`Add the ${mode} keys in Tech > Environment > KYC verification before switching it on.`, 'kyc_vendor');
    }
  }
  return mode;
}

/** Save the settings; each changed value leaves a SETTINGS line in the trail with its old and new value. */
export async function updateVerificationSettings(actorId: string, input: VerificationSettingsInput) {
  const next: Record<string, string | number> = {};
  const vendor = await vendorChoice(input.kyc_vendor);
  if (vendor !== undefined) next.kyc_vendor = vendor;
  const kycCap = cap(input.kyc_vendor_daily_attempts, 'kyc_vendor_daily_attempts');
  if (kycCap !== undefined) next.kyc_vendor_daily_attempts = kycCap;
  const bankCap = cap(input.bank_verification_daily_attempts, 'bank_verification_daily_attempts');
  if (bankCap !== undefined) next.bank_verification_daily_attempts = bankCap;

  const before = await getVerificationSettings();
  if (Object.keys(next).length > 0) {
    await AppSettingsModel.updateOne(SINGLETON, { $set: next }, { upsert: true });
  }
  const changed = Object.entries(next).filter(([key, value]) => before[key as keyof typeof before] !== value);
  await Promise.all(
    changed.map(([key, value]) =>
      logVerification({
        user_id: null,
        actor_id: actorId,
        type: null,
        vendor: 'MANUAL',
        action: 'SETTINGS',
        outcome: 'CHANGED',
        message: `${key}: ${String(before[key as keyof typeof before])} → ${String(value)}`,
      })
    )
  );
  return getVerificationSettings();
}
