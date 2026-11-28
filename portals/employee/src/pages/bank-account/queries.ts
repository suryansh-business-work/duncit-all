import { gql } from '@apollo/client';
import type {
  HrBankChangeRequest,
  HrBankSummary,
  MutationCancelMyBankChangeArgs,
  MutationRequestMyBankChangeArgs,
  MyBankAccount,
} from '@duncit/gql-types';

const CHANGE_FIELDS = `
  id
  account_holder_name
  account_number_masked
  ifsc
  bank_name
  note
  status
  decision_note
  decided_at
  created_at
`;

/** Employee > Bank Account: the salary account on my HR record, a change waiting for HR, and my last changes (null until HR adds me). */
export const MY_BANK_ACCOUNT = gql`
  query MyBankAccount {
    myBankAccount {
      current {
        account_holder_name
        account_number_masked
        ifsc
        bank_name
      }
      pending {
        ${CHANGE_FIELDS}
      }
      history {
        ${CHANGE_FIELDS}
      }
      can_request
    }
  }
`;

export const REQUEST_MY_BANK_CHANGE = gql`
  mutation RequestMyBankChange($input: BankChangeRequestInput!) {
    requestMyBankChange(input: $input) {
      id
      status
    }
  }
`;

export const CANCEL_MY_BANK_CHANGE = gql`
  mutation CancelMyBankChange($id: ID!) {
    cancelMyBankChange(id: $id) {
      id
      status
    }
  }
`;

export type BankAccountSummary = Pick<HrBankSummary, 'account_holder_name' | 'account_number_masked' | 'ifsc' | 'bank_name'>;
export type BankChangeRecord = Pick<
  HrBankChangeRequest,
  'id' | 'account_holder_name' | 'account_number_masked' | 'ifsc' | 'bank_name' | 'note' | 'status' | 'decision_note' | 'decided_at' | 'created_at'
>;
export type BankAccountRecord = Pick<MyBankAccount, 'can_request'> & {
  current: BankAccountSummary;
  pending?: BankChangeRecord | null;
  history: BankChangeRecord[];
};

export type MyBankAccountData = { myBankAccount: BankAccountRecord | null };
export type RequestBankChangeData = { requestMyBankChange: Pick<HrBankChangeRequest, 'id' | 'status'> };
export type RequestBankChangeVars = MutationRequestMyBankChangeArgs;
export type CancelBankChangeData = { cancelMyBankChange: Pick<HrBankChangeRequest, 'id' | 'status'> };
export type CancelBankChangeVars = MutationCancelMyBankChangeArgs;
