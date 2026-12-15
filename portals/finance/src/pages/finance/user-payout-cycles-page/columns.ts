import { EM_DASH, type DuncitColumn } from '@duncit/table';
import { formatDateTime, type useTranslation } from '@duncit/app-settings';
import type { PayoutCycle } from '@duncit/forms/schemas';
import { translatedRoleLabel, type WithdrawerRole } from '../withdrawals-page/roles';
import { bankStatusLabel, cycleCell, cycleOptions } from './options';
import type { UserPayoutCycleRow } from './queries';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The User Payout Cycles columns: who, their role, cycle, next due date, balance and ₹1 check. */
export function payoutCycleColumns(t: Translate, currency: string): DuncitColumn<UserPayoutCycleRow>[] {
  return [
    { field: 'name', headerName: t('finance.userPayoutCycles.colName'), flex: 1, minWidth: 180, type: 'text', valueGetter: (row) => row.name || row.email || EM_DASH },
    { field: 'email', headerName: t('finance.userPayoutCycles.colContact'), flex: 1, minWidth: 200, type: 'text', sortable: false, filterable: false, valueGetter: (row) => [row.email, row.phone].filter(Boolean).join(' · ') || EM_DASH },
    { field: 'withdrawer_role', headerName: t('finance.userPayoutCycles.colRole'), width: 160, type: 'text', sortable: false, filterable: false, valueGetter: (row) => translatedRoleLabel(t, row.withdrawer_role as WithdrawerRole) },
    {
      field: 'payout_mode_choice',
      headerName: t('finance.userPayoutCycles.colCycle'),
      width: 220,
      type: 'enum',
      options: cycleOptions(t),
      valueGetter: (row) => cycleCell(t, row.payout_mode_choice as PayoutCycle | null, row.default_payout_mode as PayoutCycle),
    },
    { field: 'next_payout_at', headerName: t('finance.userPayoutCycles.colNext'), width: 180, type: 'text', sortable: false, filterable: false, valueGetter: (row) => formatDateTime(row.next_payout_at) },
    { field: 'balance', headerName: t('finance.userPayoutCycles.colBalance'), width: 130, type: 'text', sortable: false, filterable: false, valueGetter: (row) => `${currency}${row.balance.toFixed(2)}` },
    { field: 'bank_verification', headerName: t('finance.userPayoutCycles.colBank'), width: 150, type: 'text', sortable: false, filterable: false, valueGetter: (row) => bankStatusLabel(t, row.bank_verification) },
    { field: 'bank_destination', headerName: t('finance.userPayoutCycles.colAccount'), width: 200, type: 'text', sortable: false, filterable: false, valueGetter: (row) => row.bank_destination || EM_DASH },
    { field: 'payout_mode_reason', headerName: t('finance.userPayoutCycles.colReason'), flex: 1, minWidth: 180, type: 'text', sortable: false, filterable: false, valueGetter: (row) => row.payout_mode_reason || EM_DASH },
  ];
}
