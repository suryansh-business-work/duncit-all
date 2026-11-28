import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { PAYSLIP_STATUS_COLORS, PAYSLIP_STATUS_KEYS, type PayslipStatus } from '@duncit/utils';

/** Where a salary stands — the same words and colours as the HR and Finance consoles. */
export default function PayslipStatusChip({ status }: Readonly<{ status: PayslipStatus }>) {
  const { t } = useTranslation();
  return <StatusChip status={status} colorMap={PAYSLIP_STATUS_COLORS} label={t(PAYSLIP_STATUS_KEYS[status])} />;
}
