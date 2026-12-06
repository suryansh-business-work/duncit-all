/**
 * The outside KYC vendors a PAN or Aadhaar check can go to, and what each one
 * answers. At most one is active at a time (Onboarding > Verification >
 * Settings); with none, every PAN and Aadhaar is reviewed by hand as before.
 */

export const KYC_VENDORS = ['SANDBOX', 'CASHFREE', 'SUREPASS'] as const;
export type KycVendor = (typeof KYC_VENDORS)[number];

/** The stored choice: one vendor, or NONE for a manual review of everything. */
export const KYC_VENDOR_MODES = ['NONE', ...KYC_VENDORS] as const;
export type KycVendorMode = (typeof KYC_VENDOR_MODES)[number];

export const isKycVendor = (value: unknown): value is KycVendor => (KYC_VENDORS as readonly unknown[]).includes(value);

/** What the PAN check is given: the number, and the profile name and birth date to match. */
export interface PanCheckInput {
  pan: string;
  name: string;
  dob: Date | null;
}

/**
 * The vendor's answer about a PAN. VALID carries the name the Income Tax record
 * holds (when the vendor returns it) and the vendor's own name verdict (when it
 * makes one); INVALID means the vendor found no such PAN.
 */
export type PanCheckResult =
  | { outcome: 'VALID'; registered_name: string | null; name_matched: boolean | null }
  | { outcome: 'INVALID'; reason: string };

/** An Aadhaar OTP request: SENT carries the vendor's reference for the verify step. */
export type AadhaarOtpResult = { outcome: 'SENT'; reference_id: string } | { outcome: 'INVALID'; reason: string };

/** The OTP's verdict: VALID carries the name UIDAI holds; WRONG_OTP is the person's mistake, not the vendor's. */
export type AadhaarVerifyResult = { outcome: 'VALID'; registered_name: string } | { outcome: 'WRONG_OTP'; reason: string };

/** The credentials one vendor's calls need, read from the Tech portal. */
export type KycVendorConfig = Record<string, string> & { test_mode: string };

/** One vendor's integration. `aadhaarOtp` is absent when the vendor offers no Aadhaar OTP flow. */
export interface KycVendorAdapter {
  vendor: KycVendor;
  verifyPan(cfg: KycVendorConfig, input: PanCheckInput): Promise<PanCheckResult>;
  aadhaarOtp?: {
    request(cfg: KycVendorConfig, aadhaarNumber: string): Promise<AadhaarOtpResult>;
    verify(cfg: KycVendorConfig, referenceId: string, otp: string): Promise<AadhaarVerifyResult>;
  };
}

/**
 * The vendor could not give an answer — keys missing or refused, a timeout, a
 * 5xx. Never the person's fault, so the check falls back to a manual review.
 * The message is shown to staff in the logs; it never holds a credential.
 */
export class KycVendorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KycVendorError';
  }
}

/** The purpose every vendor that asks for one is told (Sandbox wants at least 20 characters). */
export const KYC_REASON = 'Identity verification for payouts on Duncit';
