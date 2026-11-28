import { useQuery } from '@apollo/client/react';
import { Box, Stack } from '@mui/material';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import { useTranslation } from '@duncit/app-settings';
import { EmptyState, PageHeader, QueryGuard } from '@duncit/ui';
import PayslipCard from './PayslipCard';
import { MY_PAYSLIPS, type MyPayslipsData } from './queries';

const grid = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }, listStyle: 'none', m: 0, p: 0 };

/** Employee > My Payslips: every month Finance has released for me, newest first. */
export default function PayslipsPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<MyPayslipsData>(MY_PAYSLIPS, { fetchPolicy: 'cache-and-network' });
  const payslips = data?.myPayslips ?? [];

  return (
    <Stack spacing={3}>
      <PageHeader title={t('employeeSelf.payslips.title')} subtitle={t('employeeSelf.payslips.subtitle')} />
      <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={t('employeeSelf.payslips.loadFailed')}>
        {payslips.length === 0 ? (
          <EmptyState
            icon={<ReceiptLongIcon />}
            title={t('employeeSelf.payslips.empty')}
            body={t('employeeSelf.payslips.emptyBody')}
            data-testid="payslips-empty"
          />
        ) : (
          <Box sx={grid} component="ul" aria-label={t('employeeSelf.payslips.title')}>
            {payslips.map((payslip) => (
              <Box component="li" key={payslip.id}>
                <PayslipCard payslip={payslip} />
              </Box>
            ))}
          </Box>
        )}
      </QueryGuard>
    </Stack>
  );
}
