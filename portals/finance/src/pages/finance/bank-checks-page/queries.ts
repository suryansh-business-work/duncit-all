import { gql } from '@apollo/client';
import type { BankCheckDetail, BankCheckRow } from '@duncit/gql-types';

export type { BankCheckDetail, BankCheckRow };

export const BANK_CHECKS_TABLE = gql`
  query BankChecksTable($query: TableQueryInput) {
    bankChecksTable(query: $query) {
      total
      rows {
        id
        source
        record_id
        record_label
        user_name
        account_holder_name
        registered_name
        payout_method
        destination_last4
        status
        created_at
      }
    }
  }
`;

export const BANK_CHECK = gql`
  query BankCheck($id: ID!) {
    bankCheck(id: $id) {
      id
      source
      record_id
      record_label
      user_id
      user_name
      user_email
      account_holder_name
      registered_name
      payout_method
      destination_last4
      ifsc_code
      status
      account_status
      failure_reason
      created_at
      completed_at
      razorpay_contact_id
      razorpay_fund_account_id
      razorpay_validation_id
      initiated_by_name
      verification_status
    }
  }
`;

export interface BankCheckData {
  bankCheck: BankCheckDetail | null;
}
