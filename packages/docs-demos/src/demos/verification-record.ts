import { canStartRecordCheck, RECORD_CHECK_META, type RecordBankCheck } from '@duncit/verification';
import { fallbackT } from '@duncit/verification/mui';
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
