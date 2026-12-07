import { z } from 'zod';
import { BANK_ACCOUNT_NUMBER, IFSC, isAadhaar, isOtp, PAN, toDigits, UPI_ID } from '@duncit/regex';
import { WITHDRAW_METHODS } from '@duncit/forms/schemas';

import type { BankInput, BankMethod, BankValues, DocumentNumberValues, OtpValues, Verification, VerificationTranslate } from './types';

/**
 * The Aadhaar, PAN and bank forms — one set of rules for mWeb's MUI cards, the
 * partner console and the native Tamagui screen. The server applies the same
 * rules again (verification.kyc.ts), so a form here only saves a round trip.
 *
 * Schemas are factories so their messages follow the reader's language (rule 38),
 * and they never transform: react-hook-form keeps the same shape in and out.
 */

/** How a bank account can be verified — the same three a withdrawal can be paid by. */
export const BANK_METHODS: readonly BankMethod[] = WITHDRAW_METHODS;

/** Label key for each method on the picker. */
export const BANK_METHOD_LABEL_KEYS: Readonly<Record<BankMethod, string>> = {
  UPI: 'verification.methodUpi',
  IMPS: 'verification.methodImps',
  NEFT: 'verification.methodNeft',
};

export const blankDocumentNumberValues: DocumentNumberValues = { value: '' };

/** A PAN as it is checked and sent: no spaces, upper case. */
export const normalizePan = (value: string): string => value.replaceAll(' ', '').toUpperCase();

/** The Aadhaar number rule: the 12-digit shape and its checksum, typed with or without spaces. */
const aadhaarRule = (t: VerificationTranslate) =>
  z
    .string()
    .trim()
    .min(1, t('verification.aadhaarRequired'))
    .refine((value) => isAadhaar(toDigits(value)), t('verification.aadhaarInvalid'));

/** The PAN rule: 5 letters, 4 digits, 1 letter, in any case. */
const panRule = (t: VerificationTranslate) =>
  z
    .string()
    .trim()
    .min(1, t('verification.panRequired'))
    .refine((value) => PAN.test(normalizePan(value)), t('verification.panInvalid'));

/** One rule of the bank form: the field, whether it is empty, and whether its format is wrong. */
const issue = (ctx: z.RefinementCtx, path: keyof BankValues, message: string) =>
  ctx.addIssue({ code: 'custom', path: [path], message });

const checkField = (
  ctx: z.RefinementCtx,
  path: keyof BankValues,
  value: string,
  valid: (v: string) => boolean,
  t: VerificationTranslate,
  keys: Readonly<{ required: string; invalid: string }>,
) => {
  if (!value) issue(ctx, path, t(keys.required));
  else if (!valid(value)) issue(ctx, path, t(keys.invalid));
};

/**
 * The bank form. Which fields are required depends on the method, so it is a
 * superRefine rather than a union: the form keeps one set of registered fields
 * while the person switches between UPI and a bank transfer. The holder's name
 * is required for UPI too — it is what the bank's answer is compared with.
 */
export function makeBankSchema(t: VerificationTranslate) {
  return z
    .object({
      payout_method: z.enum(['UPI', 'IMPS', 'NEFT']),
      account_holder_name: z.string().trim().min(1, t('verification.holderRequired')),
      account_number: z.string().trim(),
      ifsc_code: z.string().trim(),
      upi_id: z.string().trim(),
    })
    .superRefine((v, ctx) => {
      if (v.payout_method === 'UPI') {
        checkField(ctx, 'upi_id', v.upi_id, (x) => UPI_ID.test(x), t, {
          required: 'verification.upiRequired',
          invalid: 'verification.upiInvalid',
        });
        return;
      }
      checkField(ctx, 'account_number', v.account_number, (x) => BANK_ACCOUNT_NUMBER.test(x), t, {
        required: 'verification.accountNumberRequired',
        invalid: 'verification.accountNumberInvalid',
      });
      checkField(ctx, 'ifsc_code', v.ifsc_code, (x) => IFSC.test(x.toUpperCase()), t, {
        required: 'verification.ifscRequired',
        invalid: 'verification.ifscInvalid',
      });
    });
}

/**
 * The form seeded from the account on file. The account number is never seeded:
 * the server sends it masked, and a masked number sent back would be refused.
 */
export function bankValuesFrom(item: Readonly<Pick<Verification, 'bank'>>): BankValues {
  return {
    payout_method: item.bank?.payout_method ?? 'UPI',
    account_holder_name: item.bank?.account_holder_name ?? '',
    account_number: '',
    ifsc_code: item.bank?.ifsc_code ?? '',
    upi_id: item.bank?.upi_id ?? '',
  };
}

/** The `submitBankVerification` input: only the half the chosen method needs. */
export function buildBankInput(values: Readonly<BankValues>): BankInput {
  const holder = values.account_holder_name.trim();
  if (values.payout_method === 'UPI') {
    return { payout_method: 'UPI', account_holder_name: holder, upi_id: values.upi_id.trim() };
  }
  return {
    payout_method: values.payout_method,
    account_holder_name: holder,
    account_number: values.account_number.trim(),
    ifsc_code: values.ifsc_code.trim().toUpperCase(),
  };
}

/** One masked line describing the account on file, e.g. "IMPS · ••••9012 · HDFC0001234". */
export function bankSummary(item: Readonly<Pick<Verification, 'bank'>>): string {
  const bank = item.bank;
  if (!bank) return '';
  const where = bank.payout_method === 'UPI' ? [bank.upi_id] : [bank.account_number, bank.ifsc_code];
  return [bank.payout_method, ...where].filter(Boolean).join(' · ');
}

/** The document-and-number verifications: what differs between Aadhaar and PAN. */
export interface DocumentNumberConfig {
  type: 'AADHAAR' | 'PAN';
  /** The mutation argument the number is sent as. */
  field: 'aadhaar_number' | 'pan_number';
  /** The number's validation rule, messages in the reader's language. */
  rule: (t: VerificationTranslate) => z.ZodType<string, string>;
  labelKey: string;
  placeholderKey: string;
  noteKey: string;
  onFileKey: string;
  /** The number shown once it is on file — Aadhaar's last four, the masked PAN. */
  onFile: (item: Readonly<Pick<Verification, 'aadhaar_last4' | 'pan_number'>>) => string;
  /** What the server is sent for the number. */
  toInput: (value: string) => string;
}

export const DOCUMENT_NUMBER_CONFIG: Readonly<Record<'AADHAAR' | 'PAN', DocumentNumberConfig>> = {
  AADHAAR: {
    type: 'AADHAAR',
    field: 'aadhaar_number',
    rule: aadhaarRule,
    labelKey: 'verification.aadhaarNumber',
    placeholderKey: 'verification.aadhaarPlaceholder',
    noteKey: 'verification.aadhaarNote',
    onFileKey: 'verification.aadhaarOnFile',
    onFile: (item) => (item.aadhaar_last4 ? `XXXX XXXX ${item.aadhaar_last4}` : ''),
    toInput: toDigits,
  },
  PAN: {
    type: 'PAN',
    field: 'pan_number',
    rule: panRule,
    labelKey: 'verification.panNumber',
    placeholderKey: 'verification.panPlaceholder',
    noteKey: 'verification.panNote',
    onFileKey: 'verification.panOnFile',
    onFile: (item) => item.pan_number ?? '',
    toInput: normalizePan,
  },
};

/** The form for one document-and-number verification: its number, under `value`. */
export function makeDocumentNumberSchema(config: Readonly<DocumentNumberConfig>, t: VerificationTranslate) {
  return z.object({ value: config.rule(t) });
}

export const blankOtpValues: OtpValues = { otp: '' };

/** The Aadhaar OTP form: the six digits UIDAI sent, typed with or without spaces around them. */
export function makeOtpSchema(t: VerificationTranslate) {
  return z.object({
    otp: z
      .string()
      .trim()
      .min(1, t('verification.otpRequired'))
      .refine((value) => isOtp(value), t('verification.otpInvalid')),
  });
}

/**
 * What the Aadhaar / PAN card says and asks for. With a vendor checking the PAN
 * the card becomes optional and the button verifies at once instead of sending
 * the PAN to review.
 */
export function documentNumberCopy(kind: 'AADHAAR' | 'PAN', autoCheck: boolean) {
  const auto = kind === 'PAN' && autoCheck;
  return {
    cardRequired: !auto,
    noteKey: auto ? 'verification.panAutoNote' : DOCUMENT_NUMBER_CONFIG[kind].noteKey,
    submitKey: auto ? 'verification.verifyPan' : 'verification.submitForReview',
  };
}

/**
 * The masked number or account a read-only view prints under a KYC row (a CRM
 * lead's Verification tab, on the portal and in the CRM app), or null when
 * nothing is on file or the type carries no number.
 */
export function verificationOnFile(
  item: Readonly<Pick<Verification, 'type' | 'aadhaar_last4' | 'pan_number' | 'bank' | 'contact_number'>>,
): { labelKey: string; value: string } | null {
  if (item.type === 'PHONE' || item.type === 'WHATSAPP') {
    return item.contact_number ? { labelKey: 'verification.numberOnFile', value: item.contact_number } : null;
  }
  if (item.type === 'AADHAAR' || item.type === 'PAN') {
    const config = DOCUMENT_NUMBER_CONFIG[item.type];
    const value = config.onFile(item);
    return value ? { labelKey: config.onFileKey, value } : null;
  }
  if (item.type === 'BANK_ACCOUNT') {
    const value = bankSummary(item);
    return value ? { labelKey: 'verification.bankOnFile', value } : null;
  }
  return null;
}
