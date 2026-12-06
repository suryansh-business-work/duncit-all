import { z } from 'zod';
import { DAILY_CHECKS_RANGE, KYC_VENDOR_MODES, type KycVendorMode } from '@duncit/verification';

/** What the server says about each vendor: are its keys in Tech › Environment, and can it do Aadhaar OTP. */
export interface KycVendorStatus {
  vendor: Exclude<KycVendorMode, 'NONE'>;
  configured: boolean;
  test_mode: boolean;
  aadhaar_otp: boolean;
}

export interface VerificationSettings {
  kyc_vendor: KycVendorMode;
  kyc_vendor_daily_attempts: number;
  bank_verification_daily_attempts: number;
  vendors: KycVendorStatus[];
  updated_at: string | null;
}

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/**
 * Onboarding › Verification › Settings. The same rules updateVerificationSettings
 * applies: one vendor mode, and whole-number caps inside DAILY_CHECKS_RANGE. The
 * server also refuses a vendor without keys; the form disables those choices.
 */
export function makeVerificationSettingsSchema(t: Translate) {
  const { min, max } = DAILY_CHECKS_RANGE;
  const cap = z
    .number({ error: t('onboarding.verificationPage.capInvalid', { vars: { min, max } }) })
    .int(t('onboarding.verificationPage.capInvalid', { vars: { min, max } }))
    .min(min, t('onboarding.verificationPage.capInvalid', { vars: { min, max } }))
    .max(max, t('onboarding.verificationPage.capInvalid', { vars: { min, max } }));
  return z.object({
    kyc_vendor: z.enum(KYC_VENDOR_MODES),
    kyc_vendor_daily_attempts: cap,
    bank_verification_daily_attempts: cap,
  });
}

export type VerificationSettingsValues = z.infer<ReturnType<typeof makeVerificationSettingsSchema>>;

export const valuesFrom = (settings: VerificationSettings): VerificationSettingsValues => ({
  kyc_vendor: settings.kyc_vendor,
  kyc_vendor_daily_attempts: settings.kyc_vendor_daily_attempts,
  bank_verification_daily_attempts: settings.bank_verification_daily_attempts,
});
