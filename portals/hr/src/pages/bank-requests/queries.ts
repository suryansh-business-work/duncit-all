import { gql, type TypedDocumentNode } from '@apollo/client';
import type { HrBankChangeRequest, HrBankChangeRequestDetail, HrBankSummary, MutationDecideHrBankChangeRequestArgs, QueryHrBankChangeRequestArgs } from '@duncit/gql-types';

/** HR > Bank changes: each selection only the fields its screen shows. */
const REQUEST_SELECTION = `
  id
  employee_name
  employee_code
  account_holder_name
  account_number_masked
  ifsc
  bank_name
  proof_kind
  note
  status
  decided_by
  decided_at
  decision_note
  created_at
`;

export const HR_BANK_CHANGE_REQUESTS_TABLE = gql`
  query HrBankChangeRequestsTable($query: TableQueryInput) {
    hrBankChangeRequestsTable(query: $query) {
      total
      page
      page_size
      rows { ${REQUEST_SELECTION} }
    }
  }
`;

/** The full account number and the proof link: every read is recorded on the request, so it runs only when HR opens one. */
export const HR_BANK_CHANGE_REQUEST: TypedDocumentNode<{ hrBankChangeRequest: BankRequestDetail }, QueryHrBankChangeRequestArgs> = gql`
  query HrBankChangeRequest($id: ID!) {
    hrBankChangeRequest(id: $id) {
      request { ${REQUEST_SELECTION} }
      account_number
      proof_url
      proof_expires_at
      current { account_holder_name account_number_masked ifsc bank_name }
    }
  }
`;

export const DECIDE_HR_BANK_CHANGE_REQUEST: TypedDocumentNode<{ decideHrBankChangeRequest: BankRequestRow }, MutationDecideHrBankChangeRequestArgs> = gql`
  mutation DecideHrBankChangeRequest($id: ID!, $approve: Boolean!, $note: String) {
    decideHrBankChangeRequest(id: $id, approve: $approve, note: $note) { ${REQUEST_SELECTION} }
  }
`;

// Generated shapes, narrowed to what the selections above ask for.
export type BankRequestRow = Pick<
  HrBankChangeRequest,
  | 'id'
  | 'employee_name'
  | 'employee_code'
  | 'account_holder_name'
  | 'account_number_masked'
  | 'ifsc'
  | 'bank_name'
  | 'proof_kind'
  | 'note'
  | 'status'
  | 'decided_by'
  | 'decided_at'
  | 'decision_note'
  | 'created_at'
>;

export type BankRequestDetail = Pick<HrBankChangeRequestDetail, 'account_number' | 'proof_url' | 'proof_expires_at'> & {
  request: BankRequestRow;
  current?: Pick<HrBankSummary, 'account_holder_name' | 'account_number_masked' | 'ifsc' | 'bank_name'> | null;
};

