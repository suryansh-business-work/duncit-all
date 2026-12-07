import type { UserVerificationDoc, VerificationType } from './verification.model';
import { maskTail } from './verification.kyc';

/**
 * A stored verification row as the GraphQL `Verification` type. Pure.
 *
 * `reveal` is for staff only: the person themselves sees their PAN and account
 * number masked to the last four, which is all they need to recognise them and
 * all a shoulder-surfer or a screenshot should get. Admins reviewing a PAN card
 * need the whole number to compare. The Aadhaar number is never stored whole,
 * so nobody can be shown more than its last four.
 */

const iso = (d?: Date | null) => (d ? d.toISOString() : null);

type AddressLike = {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
} | null | undefined;

export const toAddress = (a: AddressLike) =>
  a
    ? {
        line1: a.line1 ?? null,
        line2: a.line2 ?? null,
        city: a.city ?? null,
        state: a.state ?? null,
        pincode: a.pincode ?? null,
        country: a.country ?? null,
      }
    : null;

type Doc = Partial<UserVerificationDoc> | null | undefined;

const toBank = (doc: Doc, reveal: boolean) => {
  const bank = doc?.bank;
  if (!bank) return null;
  return {
    payout_method: bank.payout_method,
    account_holder_name: bank.account_holder_name ?? '',
    account_number: reveal ? (bank.account_number ?? '') : (maskTail(bank.account_number) ?? ''),
    ifsc_code: bank.ifsc_code ?? '',
    upi_id: bank.upi_id ?? '',
  };
};

const toBankCheck = (doc: Doc) => {
  const check = doc?.bank_check;
  if (!check) return null;
  return {
    state: check.state,
    registered_name: check.registered_name || null,
    failure_reason: check.failure_reason || null,
    checked_at: iso(check.checked_at),
  };
};

/** What the outside vendor said about a PAN or Aadhaar. */
const toVendorCheck = (doc: Doc) => {
  const check = doc?.vendor_check;
  if (!check) return null;
  return {
    vendor: check.vendor,
    state: check.state,
    registered_name: check.registered_name || null,
    failure_reason: check.failure_reason || null,
    test_mode: Boolean(check.test_mode),
    checked_at: iso(check.checked_at),
  };
};

export interface ViewOptions {
  reveal?: boolean;
}

export const toPub = (type: VerificationType, doc: Doc, options: ViewOptions = {}) => {
  const reveal = options.reveal === true;
  return {
    type,
    status: doc?.status ?? 'NOT_SUBMITTED',
    document_url: doc?.document_url ?? null,
    address: toAddress(doc?.address),
    aadhaar_last4: doc?.aadhaar_last4 ?? null,
    pan_number: reveal ? (doc?.pan_number ?? null) : maskTail(doc?.pan_number),
    bank: toBank(doc, reveal),
    bank_check: toBankCheck(doc),
    vendor_check: toVendorCheck(doc),
    // PHONE / WHATSAPP only: the number on the account, filled in by contactRow.
    contact_number: null as string | null,
    reject_reason: doc?.reject_reason ?? null,
    reviewed_at: iso(doc?.reviewed_at),
    updated_at: iso((doc as { updated_at?: Date } | null | undefined)?.updated_at),
  };
};

export type VerificationPub = ReturnType<typeof toPub>;

const addressLine = (a: ReturnType<typeof toAddress>) =>
  a
    ? [a.line1, a.line2, [a.city, a.state, a.pincode].filter(Boolean).join(' '), a.country]
        .filter((line) => Boolean(line?.trim()))
        .join(', ')
    : '';

const bankLine = (row: VerificationPub) => {
  const bank = row.bank;
  if (!bank) return '';
  const where = bank.payout_method === 'UPI' ? bank.upi_id : `${bank.account_number} · ${bank.ifsc_code}`;
  return [bank.payout_method, bank.account_holder_name, where].filter(Boolean).join(' · ');
};

/** The one line the review table's Details column shows and searches. Pure. */
export function detailsOf(row: VerificationPub): string {
  switch (row.type) {
    case 'ADDRESS':
      return addressLine(row.address);
    case 'AADHAAR':
      return row.aadhaar_last4 ? `XXXX XXXX ${row.aadhaar_last4}` : '';
    case 'PAN':
      return row.pan_number ?? '';
    case 'BANK_ACCOUNT':
      return bankLine(row);
    case 'PHONE':
    case 'WHATSAPP':
      return row.contact_number ?? '';
    default:
      return row.document_url ?? '';
  }
}
