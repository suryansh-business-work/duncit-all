import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import { useTranslation } from '@duncit/app-settings';
import { formatCurrency, formatMonthKey } from '@duncit/utils';
import { MY_PAYSLIPS, PayslipStatusChip, type MyPayslipsData } from '../payslips';
import DashCard from './DashCard';

/** The newest released payslip: its month, net pay and where the payment stands. */
export default function LatestPayslipCard() {
  const { t, locale } = useTranslation();
  const { data, loading, error } = useQuery<MyPayslipsData>(MY_PAYSLIPS, { fetchPolicy: 'cache-and-network' });
  const latest = data?.myPayslips[0] ?? null;

  return (
    <DashCard
      title={t('employeeSelf.dashboard.payslip.title')}
      icon={<ReceiptLongIcon color="primary" />}
      to={latest ? `/payslips/${latest.id}` : '/payslips'}
      linkLabel={t('employeeSelf.dashboard.payslip.open')}
      testId="dash-payslip"
      loading={loading && !data}
      error={data ? undefined : error}
      empty={!latest}
      emptyText={t('employeeSelf.dashboard.payslip.empty')}
    >
      {latest && (
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('employeeSelf.dashboard.payslip.netFor', { vars: { month: formatMonthKey(latest.month, locale) } })}
            </Typography>
            <PayslipStatusChip status={latest.status} />
          </Stack>
          <Typography variant="h5" component="p" sx={{ fontWeight: 'fontWeightBold' }}>
            {formatCurrency(latest.net, latest.currency, 2)}
          </Typography>
        </Stack>
      )}
    </DashCard>
  );
}
