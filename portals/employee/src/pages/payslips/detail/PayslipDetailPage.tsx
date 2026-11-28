import { useMemo } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { formatMonthKey } from '@duncit/utils';
import { MY_PAYSLIP, type MyPayslipData, type MyPayslipVars } from '../queries';
import PayslipStatusChip from '../PayslipStatusChip';
import PayslipDownloadButton from './PayslipDownloadButton';
import PayslipLineSection from './PayslipLineSection';
import PayslipSummaryCard from './PayslipSummaryCard';
import { payslipSections } from './payslip-sections';

/** Employee > My Payslips > one month: every line, the totals, the payment, and the PDF. */
export default function PayslipDetailPage() {
  const { payslipId = '' } = useParams();
  const { t, locale } = useTranslation();
  const { data, loading, error } = useQuery<MyPayslipData, MyPayslipVars>(MY_PAYSLIP, {
    variables: { id: payslipId },
    fetchPolicy: 'cache-and-network',
  });
  const payslip = data?.myPayslip ?? null;
  const sections = useMemo(() => (payslip ? payslipSections(t, locale, payslip) : []), [t, locale, payslip]);

  return (
    <Stack spacing={3}>
      <div>
        <DuncitButton component={RouterLink} to="/payslips" startIcon={<ArrowBackIcon />} data-testid="payslip-back">
          {t('employeeSelf.payslip.back')}
        </DuncitButton>
      </div>
      <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={t('employeeSelf.payslip.loadFailed')}>
        {payslip && (
          <Stack spacing={3}>
            <PageHeader
              title={t('employeeSelf.payslip.title', { vars: { month: formatMonthKey(payslip.month, locale) } })}
              actions={
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <PayslipStatusChip status={payslip.status} />
                  <PayslipDownloadButton payslip={payslip} />
                </Stack>
              }
            />
            <PayslipSummaryCard payslip={payslip} />
            {sections.map((section) => (
              <PayslipLineSection
                key={section.id}
                title={section.title}
                subtitle={section.subtitle}
                rows={section.rows}
                total={section.total}
                testId={`payslip-${section.id}`}
              />
            ))}
          </Stack>
        )}
      </QueryGuard>
    </Stack>
  );
}
