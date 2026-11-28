/**
 * Salary-account changes for the page specs: a request, its audited detail
 * (full number + proof link) and the decision the dialog sends.
 */
import type { MockedResponse } from '@apollo/client/testing';
import {
  DECIDE_HR_BANK_CHANGE_REQUEST,
  HR_BANK_CHANGE_REQUEST,
  HR_BANK_CHANGE_REQUESTS_TABLE,
  type BankRequestDetail,
  type BankRequestRow,
} from '../../src/pages/bank-requests/queries';
import { STUB_PAGE_VARIABLES } from './table-stub';

export const bankRequestsTableMock = (rows: BankRequestRow[]): MockedResponse => ({
  request: { query: HR_BANK_CHANGE_REQUESTS_TABLE, variables: STUB_PAGE_VARIABLES },
  result: { data: { hrBankChangeRequestsTable: { __typename: 'HrBankChangeRequestTablePage', total: rows.length, page: 1, page_size: 100, rows } } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

export function bankRequestRecord(over: Partial<BankRequestRow> = {}): BankRequestRow {
  return {
    __typename: 'HrBankChangeRequest',
    id: 'br1',
    employee_name: 'Meera Nair',
    employee_code: 'EMP-0001',
    account_holder_name: 'Meera Nair',
    account_number_masked: 'XXXXXX4321',
    ifsc: 'HDFC0001234',
    bank_name: 'HDFC Bank',
    proof_kind: 'IMAGE',
    note: 'Moved to my salary account',
    status: 'PENDING',
    decided_by: null,
    decided_at: null,
    decision_note: null,
    created_at: '2026-11-27T09:00:00.000Z',
    ...over,
  } as BankRequestRow;
}

export function bankRequestDetail(request: BankRequestRow = bankRequestRecord()): BankRequestDetail {
  return {
    __typename: 'HrBankChangeRequestDetail',
    request,
    account_number: '50100987654321',
    proof_url: 'https://files.example.test/hr-bank-proof/br1?sig=abc',
    proof_expires_at: '2026-11-28T10:15:00.000Z',
    current: { __typename: 'HrBankSummary', account_holder_name: 'Meera Nair', account_number_masked: 'XXXXXX1111', ifsc: 'ICIC0000001', bank_name: 'ICICI Bank' },
  } as BankRequestDetail;
}

/** `result` is a spy, so a spec can tell whether the audited read happened at all. */
export const bankDetailMock = (detail: BankRequestDetail, result: () => unknown): MockedResponse => ({
  request: { query: HR_BANK_CHANGE_REQUEST, variables: { id: detail.request.id } },
  result,
  maxUsageCount: Number.POSITIVE_INFINITY,
});

export const decideBankMock = (variables: { id: string; approve: boolean; note: string | null }, result: () => unknown): MockedResponse => ({
  request: { query: DECIDE_HR_BANK_CHANGE_REQUEST, variables },
  result,
});
