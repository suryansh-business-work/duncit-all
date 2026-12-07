/**
 * The account-verification shapes every surface reads.
 *
 * These mirror the server's `myVerifications` payload exactly. They live here
 * rather than beside each page because mWeb, the partner console and the native
 * app all render the same three rows, and three hand-kept copies of one union is
 * how "Under review" ends up spelt two ways (CLAUDE.md rules 27 and 40).
 */

/**
 * The things an account can verify. EMAIL is settled by signing in; PHONE and
 * WHATSAPP by a code sent to the account's own number (SMS, WhatsApp); AADHAAR
 * and PAN are reviewed by an admin; BANK_ACCOUNT is confirmed by Razorpay's ₹1
 * check.
 */
export type VerificationType = 'IDENTITY' | 'ADDRESS' | 'EMAIL' | 'PHONE' | 'WHATSAPP' | 'AADHAAR' | 'PAN' | 'BANK_ACCOUNT';

/** The account numbers a code can prove — the server's ContactPhoneField. */
export type ContactField = 'PHONE' | 'WHATSAPP';

/** Where the ₹1 bank check stands — the server's BankCheckState. */
export type BankCheckState = 'IN_PROGRESS' | 'MATCHED' | 'MISMATCH' | 'FAILED';

/** How a bank verification is paid to — the server's WithdrawalMethod. */
export type BankMethod = 'UPI' | 'IMPS' | 'NEFT';

/** The account a BANK_ACCOUNT verification is about (number masked to its last four). */
export interface VerificationBank {
  payout_method: BankMethod;
  account_holder_name: string;
  account_number: string;
  ifsc_code: string;
  upi_id: string;
}

/** What Razorpay's ₹1 check found. */
export interface VerificationBankCheck {
  state: BankCheckState;
  registered_name?: string | null;
  failure_reason?: string | null;
}

/** Where an outside vendor's PAN or Aadhaar check stands — the server's VendorCheckState. */
export type VendorCheckState = 'IN_PROGRESS' | 'MATCHED' | 'MISMATCH' | 'INVALID' | 'ERROR';

/** What the vendor found: the holder's name on the Income Tax or UIDAI record. */
export interface VerificationVendorCheck {
  state: VendorCheckState;
  registered_name?: string | null;
}

/**
 * What the verification page may offer now — the server's VerificationOptions.
 * Both false when no vendor is active: PAN and Aadhaar then go to an admin with the card.
 */
export interface VerificationOptions {
  /** PAN is checked by a vendor; the card is optional. */
  pan_auto_check: boolean;
  /** Aadhaar can be verified with an OTP to the Aadhaar-linked phone. */
  aadhaar_otp: boolean;
}

/** The Aadhaar OTP form's state. */
export interface OtpValues {
  otp: string;
}

/** Where one verification currently stands. */
export type VerificationStatus =
  | 'NOT_SUBMITTED'
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'VERIFIED_BY_APP';

/**
 * The visual weight of a status, named by meaning rather than by colour.
 *
 * A framework-free tone is what lets one status table serve MUI and Tamagui:
 * each surface maps the tone onto its own palette instead of the package
 * shipping a hex code MUI cannot theme or a palette name Tamagui cannot read.
 */
export type VerificationTone = 'neutral' | 'pending' | 'success' | 'error';

/** The residential address behind an ADDRESS verification. */
export interface VerificationAddress {
  line1: string | null;
  line2: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  country: string | null;
}

/**
 * One row of `myVerifications`. The KYC fields are optional: a surface selects
 * only what it draws, and older selections never asked for them.
 */
export interface Verification {
  type: VerificationType;
  status: VerificationStatus;
  document_url: string | null;
  reject_reason: string | null;
  address: VerificationAddress | null;
  /** AADHAAR: the last four digits — all Duncit keeps. */
  aadhaar_last4?: string | null;
  /** PAN: masked to the last four. */
  pan_number?: string | null;
  bank?: VerificationBank | null;
  bank_check?: VerificationBankCheck | null;
  /** AADHAAR / PAN checked by an outside vendor. */
  vendor_check?: VerificationVendorCheck | null;
  /** BANK_ACCOUNT: ₹1 checks the person may still start in the next 24 hours. */
  bank_attempts_left?: number | null;
  /** PHONE / WHATSAPP: the number on the account, masked to its last four. Null when there is none. */
  contact_number?: string | null;
}

/** The Aadhaar or PAN form's state: the number as typed. */
export interface DocumentNumberValues {
  value: string;
}

/** The bank form's state — every field a string, because inputs are. */
export interface BankValues {
  payout_method: BankMethod;
  account_holder_name: string;
  account_number: string;
  ifsc_code: string;
  upi_id: string;
}

/** The `submitBankVerification` input — only the half the method needs. */
export interface BankInput {
  payout_method: BankMethod;
  account_holder_name: string;
  account_number?: string;
  ifsc_code?: string;
  upi_id?: string;
}

/** The address form's own state — always strings, because RN inputs are. */
export interface AddressValues {
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

/** The `submitAddressVerification` input — blanks dropped. */
export interface AddressInput {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country?: string;
}

/**
 * The translator a caller hands in.
 *
 * Typed locally so the root entrypoint stays dependency-free: the native app,
 * mWeb and the portals each resolve `t` through their own provider, and all
 * three satisfy this signature.
 */
export type VerificationTranslate = (key: string) => string;
