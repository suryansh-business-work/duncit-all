import { GraphQLError } from 'graphql';
import { isAadhaarNumber, PAN_PATTERN } from '@utils/field-formats';
import { validatedBankAccountInput, type BankAccountInput, type BankPayoutMethod } from '@modules/finance/finance/bankAccount';

/**
 * The input rules and display masks for the AADHAAR, PAN and BANK_ACCOUNT
 * verifications. Pure: no database, no Razorpay.
 *
 * These are the server half of the rules `@duncit/verification` applies in the
 * forms — the API, an MCP tool and an old app all meet them here.
 */

const badInput = (message: string, field: string) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });

/** Digits only — people type an Aadhaar number in groups of four. */
const digitsOf = (value: string) => value.replaceAll(/[\s-]/g, '');

/**
 * The last four digits of a valid Aadhaar number — the only part that is kept.
 * The number is checked whole (shape and checksum) and then thrown away.
 */
export function aadhaarLast4(raw: string): string {
  const digits = digitsOf(String(raw));
  if (!isAadhaarNumber(digits)) {
    throw badInput('Enter the 12-digit Aadhaar number exactly as it is printed on the card.', 'aadhaar_number');
  }
  return digits.slice(-4);
}

/** A PAN in its stored form: trimmed, upper case, and the right shape. */
export function cleanPan(raw: string): string {
  const pan = String(raw).replaceAll(/\s/g, '').toUpperCase();
  if (!PAN_PATTERN.test(pan)) throw badInput('Enter the 10-character PAN, such as ABCDE1234F.', 'pan_number');
  return pan;
}

/** Everything but the last `keep` characters hidden. Pure. */
export function maskTail(value: string | null | undefined, keep = 4): string | null {
  if (!value) return null;
  if (value.length <= keep) return value;
  return '•'.repeat(value.length - keep) + value.slice(-keep);
}

export interface BankVerificationInput {
  payout_method: BankPayoutMethod;
  account_holder_name: string;
  account_number: string;
  ifsc_code: string;
  upi_id: string;
}

/**
 * Bank details to check, complete for the chosen method.
 *
 * The format rules are the ones every payout form already applies
 * ({@link validatedBankAccountInput}); here the fields also become required,
 * because a check needs a destination, and the holder's name is required for
 * UPI too — it is what the bank's answer is compared with. A UPI check keeps
 * only the UPI ID and a bank check only the account, so a stray value in the
 * other half cannot ride along.
 */
export function bankVerificationInput(raw: BankAccountInput): BankVerificationInput {
  const bank = validatedBankAccountInput(raw);
  if (!bank.payout_method) throw badInput('Choose UPI, IMPS or NEFT.', 'payout_method');
  if (!bank.account_holder_name) {
    throw badInput('Enter the account holder name exactly as the bank has it.', 'account_holder_name');
  }
  const isUpi = bank.payout_method === 'UPI';
  if (isUpi && !bank.upi_id) throw badInput('Enter the UPI ID, such as name@bank.', 'upi_id');
  if (!isUpi && !bank.account_number) throw badInput('Enter the account number.', 'account_number');
  if (!isUpi && !bank.ifsc_code) throw badInput('Enter the IFSC code.', 'ifsc_code');
  return {
    payout_method: bank.payout_method,
    account_holder_name: bank.account_holder_name,
    account_number: isUpi ? '' : bank.account_number,
    ifsc_code: isUpi ? '' : bank.ifsc_code,
    upi_id: isUpi ? bank.upi_id : '',
  };
}

/** The last four characters of where the money would go — for the attempt log and the trail; '' when there is no account. Pure. */
export function destinationLast4(bank: { payout_method?: string | null; upi_id?: string | null; account_number?: string | null } | null | undefined): string {
  const where = bank?.payout_method === 'UPI' ? bank.upi_id : bank?.account_number;
  return (where ?? '').split('@')[0].slice(-4);
}
