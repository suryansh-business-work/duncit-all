import { canStartRecordCheck, RECORD_CHECK_META, type RecordBankCheck } from '@duncit/verification';
import { fallbackT, payoutAccountText, type PayoutAccountOption } from '@duncit/verification/mui';
import { defineDemo } from '../types';

interface RecordMock {
  /** The record's check exactly as `recordBankCheck` answers it. */
  check: RecordBankCheck;
}

/** The ₹1 check on a payout account saved on a host, venue, e-commerce brand or club admin. */
export const recordBankCheckDemo = defineDemo<RecordMock>({
  id: 'record-check',
  title: 'Payout account on a record — the ₹1 check',
  note: 'Set can_check to false (details incomplete) or status to IN_PROGRESS / VERIFIED and the button stops being offered. Editing the saved account makes the server answer NOT_VERIFIED again.',
  mock: {
    check: {
      source: 'HOST',
      record_id: 'host-1',
      can_check: true,
      status: 'NOT_VERIFIED',
      account_holder_name: 'Aarav Mehta',
      registered_name: '',
      destination_last4: '4321',
      failure_reason: '',
      checked_at: null,
    },
  },
  compute: (mock) => ({
    Chip: { label: fallbackT(RECORD_CHECK_META[mock.check.status].labelKey), tone: RECORD_CHECK_META[mock.check.status].tone },
    Button: canStartRecordCheck(mock.check) ? 'offered' : 'hidden',
    Account: mock.check.destination_last4 ? `••••${mock.check.destination_last4}` : null,
  }),
});

interface PickerMock {
  /** `myPayoutAccounts` as the withdraw dialog receives it. */
  accounts: PayoutAccountOption[];
}

/** The withdraw dialog's account picker (mWeb and Partners): verified accounts only. */
export const payoutAccountPickerDemo = defineDemo<PickerMock>({
  id: 'payout-account-picker',
  title: 'Withdraw — pick a verified payout account',
  note: 'Empty the list and the picker says no account is verified yet, and its link reads "Verify an account" instead of "Change account". Both open Verification.',
  mock: {
    accounts: [
      { id: 'USER:1', label: 'Aarav Mehta', account_holder_name: 'Aarav Mehta', destination_masked: 'aa***@okhdfc' },
      { id: 'HOST:2', label: '', account_holder_name: 'Cafe Lumen', destination_masked: 'XXXXXXXX9012 · HDFC0001234' },
    ],
  },
  compute: (mock) => ({
    Options: mock.accounts.map(payoutAccountText),
    'Picked first': mock.accounts[0]?.id ?? null,
    Link: mock.accounts.length > 0 ? 'Change account' : 'Verify an account',
  }),
});
