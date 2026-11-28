import { Link as RouterLink } from 'react-router';
import { Card, CardActionArea, CardContent, Stack, Typography } from '@mui/material';
import { formatDay, useTranslation } from '@duncit/app-settings';
import { formatCurrency, formatMonthKey } from '@duncit/utils';
import PayslipStatusChip from './PayslipStatusChip';
import type { PayslipSummary } from './queries';

/** One released month: its name, the net pay and where the payment stands. Opens the payslip. */
export default function PayslipCard({ payslip }: Readonly<{ payslip: PayslipSummary }>) {
  const { t, locale } = useTranslation();
  const month = formatMonthKey(payslip.month, locale);
  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardActionArea
        component={RouterLink}
        to={`/payslips/${payslip.id}`}
        aria-label={t('employeeSelf.payslips.open', { vars: { month } })}
        data-testid={`payslip-card-${payslip.id}`}
        sx={{ height: '100%' }}
      >
        <CardContent>
          <Stack spacing={1}>
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 'fontWeightBold' }}>
                {month}
              </Typography>
              <PayslipStatusChip status={payslip.status} />
            </Stack>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('employeeSelf.payslip.net')}
            </Typography>
            <Typography variant="h5" component="p" sx={{ fontWeight: 'fontWeightBold' }}>
              {formatCurrency(payslip.net, payslip.currency, 2)}
            </Typography>
            {payslip.pay_on && (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('employeeSelf.payslips.payOn', { vars: { date: formatDay(payslip.pay_on) } })}
              </Typography>
            )}
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}
