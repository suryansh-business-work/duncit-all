import { GraphQLError } from 'graphql';
import { matchVerified, verifiedAccountsFor, type VerifiedAccount } from '@modules/finance/payout/payout.accounts';
import type { WithdrawalMethod } from './wallet.model';
import { maskAccountNumber, maskUpiId } from './walletStatement.service';

/**
 * Where a withdrawal may be paid: only to an account Duncit has verified for the
 * person (the ₹1 bank check, or an approved host / venue / brand / club admin
 * record). A new app picks one by `account_id`; an older one still sends the
 * details, which are accepted only when they ARE one of those accounts.
 */

export interface WithdrawalAccountInput {
  account_id?: string | null;
  payout_method?: string | null;
  account_holder_name?: string | null;
  account_number?: string | null;
  ifsc_code?: string | null;
  upi_id?: string | null;
}

const refused = (message: string, code: string) => new GraphQLError(message, { extensions: { code, field: 'account_id' } });

/** UPI is paid by UPI; a bank account by the IMPS or NEFT asked for, else the way it was verified. Pure. */
export function transferMethod(account: Pick<VerifiedAccount, 'payout_method'>, asked: string | null | undefined): WithdrawalMethod {
  if (account.payout_method === 'UPI') return 'UPI';
  return asked === 'IMPS' || asked === 'NEFT' ? asked : account.payout_method;
}

const hasDetails = (input: WithdrawalAccountInput) => Boolean(input.upi_id?.trim() || input.account_number?.trim());

/** The verified account a withdrawal pays and how, or a refusal that says what to do. */
export async function withdrawalAccount(
  userId: string,
  input: WithdrawalAccountInput
): Promise<{ account: VerifiedAccount; method: WithdrawalMethod }> {
  if (!input.account_id && !hasDetails(input)) throw refused('Choose the account to be paid.', 'BAD_USER_INPUT');
  const accounts = await verifiedAccountsFor(userId);
  const account = input.account_id
    ? (accounts.find((a) => a.id === input.account_id) ?? null)
    : matchVerified(accounts, {
        payout_method: input.payout_method ?? undefined,
        account_holder_name: input.account_holder_name ?? undefined,
        account_number: input.account_number ?? undefined,
        ifsc_code: input.ifsc_code ?? undefined,
        upi_id: input.upi_id ?? undefined,
      });
  if (!account) {
    throw refused('Verify this account with the ₹1 bank check before withdrawing to it.', 'PAYOUT_ACCOUNT_NOT_VERIFIED');
  }
  return { account, method: transferMethod(account, input.payout_method) };
}

/** A verified account as its owner sees it: where it pays, masked. Pure. */
export function payoutAccountPub(account: VerifiedAccount) {
  const destination =
    account.payout_method === 'UPI' ? maskUpiId(account.upi_id) : `${maskAccountNumber(account.account_number)} · ${account.ifsc_code}`;
  return {
    id: account.id,
    source: account.source,
    label: account.label,
    payout_method: account.payout_method,
    account_holder_name: account.account_holder_name,
    destination_masked: destination,
  };
}

/** The signed-in person's verified accounts, masked, for the withdraw picker. */
export async function myPayoutAccounts(userId: string) {
  return (await verifiedAccountsFor(userId)).map(payoutAccountPub);
}
