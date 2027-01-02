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
      on_hold_amount
      pending_payouts_amount
      verified_payout_accounts {
        id
        payout_method
        destination_masked
      }
    }
    myWalletTransactions {
      id
      type
      amount
      balance_after
      source
      reason
      created_at
      reference
      status
      pod_title
      payout_kind
      gross_amount
      deductions {
        type
        pct
        amount
      }
      has_payout_statement
      commission_invoice_release_id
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
      display_status
      requested_amount
      approved_amount
      decision_reason
      payout_failure_reason
      destination_masked
      paid_at
    }
  }
`;

/** The payout statement PDF behind one of the partner's own earnings. */
export const PAYOUT_STATEMENT_FILE = gql`
  query PartnerPayoutStatementFile($transaction_id: ID!) {
    myPayoutStatementFile(transaction_id: $transaction_id) {
      filename
      mime
      content_base64
    }
  }
`;

/** Duncit's commission tax invoice on one of the partner's own seller payouts. */
export const COMMISSION_INVOICE_FILE = gql`
  query PartnerCommissionInvoiceFile($release_doc_id: ID!) {
    commissionInvoiceFile(release_doc_id: $release_doc_id) {
      filename
      mime
      content_base64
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
