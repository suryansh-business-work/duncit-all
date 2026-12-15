import { gql, type TypedDocumentNode } from '@apollo/client';
import type { WalletStatementVariables } from '@duncit/forms/schemas';
import type { WalletStatementFileData } from './statement/statement.types';

export const MY_WALLET = gql`
  query MyWallet {
    myWallet {
      balance
      currency_symbol
      payout_mode
      payout_mode_choice
      default_payout_mode
      next_payout_at
      min_withdrawal_amount
      can_withdraw
    }
    myWalletTransactions {
      id
      type
      amount
      balance_after
      source
      reason
      created_at
    }
    myWithdrawals {
      id
      withdrawal_id
      amount
      status
      payout_method
      scheduled_for
      reject_reason
      created_at
      razorpay_payout_id
      payout_utr
    }
  }
`;

/** The caller's own wallet statement for a period, as a PDF or CSV file (base64). */
export const WALLET_STATEMENT_FILE: TypedDocumentNode<WalletStatementFileData, WalletStatementVariables> = gql`
  query PartnerWalletStatementFile($input: WalletStatementInput!, $format: WalletStatementFormat!) {
    myWalletStatementFile(input: $input, format: $format) {
      filename
      mime
      content_base64
      transaction_count
    }
  }
`;

export const REQUEST_WITHDRAWAL = gql`
  mutation RequestWithdrawal($input: RequestWithdrawalInput!) {
    requestWithdrawal(input: $input) {
      id
      status
    }
  }
`;

/** The signed-in partner's verified payout accounts, masked: the only places a withdrawal may go. */
export const MY_PAYOUT_ACCOUNTS = gql`
  query PartnerMyPayoutAccounts {
    myPayoutAccounts {
      id
      label
      payout_method
      account_holder_name
      destination_masked
    }
  }
`;

/** Pick your own payout cycle; null goes back to Duncit's default. */
export const SET_MY_PAYOUT_CYCLE = gql`
  mutation PartnerSetMyPayoutCycle($mode: PayoutMode) {
    setMyPayoutCycle(mode: $mode) {
      payout_mode
      payout_mode_choice
      default_payout_mode
      next_payout_at
    }
  }
`;
