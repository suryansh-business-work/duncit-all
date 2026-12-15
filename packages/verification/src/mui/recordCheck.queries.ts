import { gql } from '@apollo/client';

const CHECK_FIELDS = `
  source
  record_id
  can_check
  status
  account_holder_name
  registered_name
  destination_last4
  failure_reason
  checked_at
`;

/** Where the ₹1 check of a record's saved payout account stands. */
export const RECORD_BANK_CHECK = gql`
  query RecordBankCheck($source: BankRecordSource!, $record_id: ID!) {
    recordBankCheck(source: $source, record_id: $record_id) {
      ${CHECK_FIELDS}
    }
  }
`;

/** Send the ₹1 to the saved account. */
export const START_RECORD_BANK_CHECK = gql`
  mutation StartRecordBankCheck($source: BankRecordSource!, $record_id: ID!) {
    startRecordBankCheck(source: $source, record_id: $record_id) {
      ${CHECK_FIELDS}
    }
  }
`;

/** Ask Razorpay for the answer to the running check. */
export const REFRESH_RECORD_BANK_CHECK = gql`
  mutation RefreshRecordBankCheck($source: BankRecordSource!, $record_id: ID!) {
    refreshRecordBankCheck(source: $source, record_id: $record_id) {
      ${CHECK_FIELDS}
    }
  }
`;
