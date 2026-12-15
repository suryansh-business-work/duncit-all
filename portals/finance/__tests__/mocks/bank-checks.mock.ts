import type { MockedResponse } from '@apollo/client/testing';
import { BANK_CHECK, type BankCheckDetail, type BankCheckRow } from '../../src/pages/finance/bank-checks-page/queries';

/** A finished ₹1 check on a host's saved payout account. */
export const makeBankCheckRow = (over: Partial<BankCheckRow> = {}): BankCheckRow => ({
  id: 'bc1',
  source: 'HOST',
  record_id: 'h1',
  record_label: 'Aarav Events',
  user_name: 'Aarav Mehta',
  account_holder_name: 'Aarav Mehta',
  registered_name: 'AARAV MEHTA',
  payout_method: 'BANK',
  destination_last4: '4321',
  status: 'VERIFIED',
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

export const makeBankCheckDetail = (over: Partial<BankCheckDetail> = {}): BankCheckDetail => ({
  id: 'bc1',
  source: 'HOST',
  record_id: 'h1',
  record_label: 'Aarav Events',
  user_id: 'u1',
  user_name: 'Aarav Mehta',
  user_email: 'aarav@duncit.com',
  account_holder_name: 'Aarav Mehta',
  registered_name: 'AARAV MEHTA',
  payout_method: 'BANK',
  destination_last4: '4321',
  ifsc_code: 'HDFC0001234',
  status: 'VERIFIED',
  account_status: 'active',
  failure_reason: null,
  created_at: '2026-12-01T10:00:00.000Z',
  completed_at: '2026-12-01T10:01:00.000Z',
  razorpay_contact_id: 'cont_1',
  razorpay_fund_account_id: 'fa_1',
  razorpay_validation_id: 'fav_1',
  initiated_by_name: 'Finance Admin',
  verification_status: null,
  ...over,
});

export const bankCheckMock = (detail: BankCheckDetail | null, id = 'bc1'): MockedResponse => ({
  request: { query: BANK_CHECK, variables: { id } },
  result: { data: { bankCheck: detail ? { __typename: 'BankCheckDetail', ...detail } : null } },
});

export const bankCheckErrorMock = (id = 'bc1'): MockedResponse => ({
  request: { query: BANK_CHECK, variables: { id } },
  error: new Error('bank check unavailable'),
});
