import { Chip } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import {
  HR_PAYOUT_STATUS_COLORS,
  HR_PAYOUT_STATUS_KEYS,
  HR_PAYROLL_RUN_STATUS_COLORS,
  HR_PAYROLL_RUN_STATUS_KEYS,
  type HrPayoutStatus,
  type HrPayrollRunStatus,
} from '@duncit/utils';

/** A run's status in the words and colours every console shares (`hrShared`). */
export function RunStatusChip({ status }: Readonly<{ status: HrPayrollRunStatus }>) {
  const { t } = useTranslation();
  return <Chip size="small" color={HR_PAYROLL_RUN_STATUS_COLORS[status]} label={t(HR_PAYROLL_RUN_STATUS_KEYS[status])} />;
}

/** Where one salary's payout stands with Razorpay. PAID only ever comes from Razorpay's own answer. */
export function PayoutStatusChip({ status }: Readonly<{ status: HrPayoutStatus }>) {
  const { t } = useTranslation();
  return <Chip size="small" color={HR_PAYOUT_STATUS_COLORS[status]} label={t(HR_PAYOUT_STATUS_KEYS[status])} />;
}

/** A salary HR kept out of the payout. The reason is shown as text beside it, never only on hover. */
export function HeldChip() {
  const { t } = useTranslation();
  return <Chip size="small" color="warning" variant="outlined" label={t('financePayroll.lines.held')} />;
}
