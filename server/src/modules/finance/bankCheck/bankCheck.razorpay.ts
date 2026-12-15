import crypto from 'node:crypto';
import { GraphQLError } from 'graphql';
import {
  createContact,
  createFundAccount,
  createFundAccountValidation,
  createVpaValidation,
  type PayoutDestination,
} from '@modules/finance/payout/razorpayX.gateway';
import type { BankVerificationInput } from '@modules/access/verification/verification.kyc';

/**
 * What the ₹1 bank check needs from Razorpay, shared by a person's own
 * verification and the checks of partner records.
 */

/**
 * Contact, fund account and the validation itself. A bank account takes three
 * calls and the ₹1 leaves on the last; a UPI address is one call (Razorpay's
 * VPA check creates the contact and fund account inline).
 */
export async function openValidation(args: {
  bank: BankVerificationInput;
  contactReference: string;
  reference: string;
  idempotencyKey: string;
}) {
  if (args.bank.payout_method === 'UPI') {
    return createVpaValidation({
      name: args.bank.account_holder_name,
      upiId: args.bank.upi_id,
      contactReference: args.contactReference,
      reference: args.reference,
      idempotencyKey: args.idempotencyKey,
    });
  }
  const contactId = await createContact({ name: args.bank.account_holder_name, reference: args.contactReference });
  const destination: PayoutDestination = {
    kind: 'BANK',
    name: args.bank.account_holder_name,
    account_number: args.bank.account_number,
    ifsc: args.bank.ifsc_code,
  };
  const fundAccountId = await createFundAccount(contactId, destination);
  const validation = await createFundAccountValidation({
    fundAccountId,
    reference: args.reference,
    idempotencyKey: args.idempotencyKey,
  });
  return { contactId, fundAccountId, validation };
}

/** The message a person sees when Razorpay refused the request. Config problems stay in the log. */
const REFUSED_PREFIX = 'RazorpayX rejected the request: ';

export function userFacingFailure(error: unknown): string {
  if (error instanceof GraphQLError && error.extensions.razorpay_status === 400 && error.message.startsWith(REFUSED_PREFIX)) {
    return `The bank details were refused: ${error.message.slice(REFUSED_PREFIX.length)}`;
  }
  return 'We could not check this account right now. Please try again later.';
}

/**
 * A fingerprint of where the money goes and in whose name. IMPS and NEFT to the
 * same account are one destination. Pure.
 */
export function destinationHash(bank: BankVerificationInput): string {
  const where = bank.payout_method === 'UPI' ? `upi:${bank.upi_id.toLowerCase()}` : `bank:${bank.account_number}:${bank.ifsc_code}`;
  return crypto.createHash('sha256').update(`${where}:${bank.account_holder_name.toLowerCase()}`).digest('hex');
}

/**
 * A brand keeps its payout details flat, with no method of its own: a bank
 * account with its IFSC is paid by IMPS, otherwise the UPI ID. Pure.
 */
export function brandBank(brand: {
  account_holder_name?: string | null;
  account_number?: string | null;
  ifsc_code?: string | null;
  upi_id?: string | null;
}) {
  return {
    payout_method: brand.account_number && brand.ifsc_code ? 'IMPS' : 'UPI',
    account_holder_name: brand.account_holder_name ?? '',
    account_number: brand.account_number ?? '',
    ifsc_code: brand.ifsc_code ?? '',
    upi_id: brand.upi_id ?? '',
  };
}
