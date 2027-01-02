import { useQuery } from '@apollo/client/react';
import { useParams } from 'react-router';
import { Chip, Stack, Typography } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { RECORD_CHECK_META, type RecordCheckStatus } from '@duncit/verification';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import DetailCard from '../failed-payments-page/detail/DetailCard';
import { BANK_CHECK, type BankCheckData, type BankCheckDetail } from './queries';
import { statusLabel } from './options';

const TONE_COLOR = { success: 'success', error: 'error', pending: 'warning', neutral: 'default' } as const;

function Body({ detail }: Readonly<{ detail: BankCheckDetail }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const meta = RECORD_CHECK_META[detail.status as RecordCheckStatus];
  const when = (iso?: string | null) => (iso ? formatDateTime(iso) : '');

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { xs: 'flex-start', sm: 'center' } }}>
        <Typography component="h1" variant="h5" sx={{ fontWeight: 700 }}>
          {detail.record_label || detail.user_name || t('finance.bankChecks.detailTitle')}
        </Typography>
        <Chip size="small" label={statusLabel(t, detail.status)} color={meta ? TONE_COLOR[meta.tone] : 'default'} />
      </Stack>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: 'stretch' }}>
        <DetailCard
          title={t('finance.bankChecks.whoSection')}
          testId="bank-check-who-card"
          lines={[
            { label: t('finance.bankChecks.colSource'), value: t(`finance.bankChecks.source.${detail.source}`) },
            { label: t('finance.bankChecks.colRecord'), value: detail.record_label },
            { label: t('finance.bankChecks.owner'), value: detail.user_name },
            { label: t('finance.bankChecks.ownerEmail'), value: detail.user_email },
            { label: t('finance.bankChecks.startedBy'), value: detail.initiated_by_name },
          ]}
        />
        <DetailCard
          title={t('finance.bankChecks.accountSection')}
          testId="bank-check-account-card"
          lines={[
            { label: t('finance.bankChecks.colMethod'), value: detail.payout_method },
            { label: t('finance.bankChecks.colHolder'), value: detail.account_holder_name },
            { label: t('finance.bankChecks.colRegisteredName'), value: detail.registered_name },
            { label: t('finance.bankChecks.colAccount'), value: detail.destination_last4 ? `••••${detail.destination_last4}` : '' },
            { label: t('finance.bankChecks.ifsc'), value: detail.ifsc_code },
          ]}
        />
      </Stack>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: 'stretch' }}>
        <DetailCard
          title={t('finance.bankChecks.resultSection')}
          testId="bank-check-result-card"
          lines={[
            { label: t('finance.bankChecks.colStatus'), value: statusLabel(t, detail.status) },
            { label: t('finance.bankChecks.razorpayStatus'), value: detail.account_status },
            { label: t('finance.bankChecks.failureReason'), value: detail.failure_reason },
            { label: t('finance.bankChecks.colWhen'), value: when(detail.created_at) },
            { label: t('finance.bankChecks.completedAt'), value: when(detail.completed_at) },
            { label: t('finance.bankChecks.personStatus'), value: detail.verification_status ?? '' },
          ]}
        />
        <DetailCard
          title={t('finance.bankChecks.razorpaySection')}
          testId="bank-check-razorpay-card"
          lines={[
            { label: t('finance.bankChecks.contactId'), value: detail.razorpay_contact_id },
            { label: t('finance.bankChecks.fundAccountId'), value: detail.razorpay_fund_account_id },
            { label: t('finance.bankChecks.validationId'), value: detail.razorpay_validation_id },
          ]}
        />
      </Stack>
    </Stack>
  );
}

/** Finance › Bank Verification › one ₹1 check: whose account, what the bank said, and the Razorpay references. */
export default function BankCheckDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<BankCheckData>(BANK_CHECK, { variables: { id }, skip: !id, fetchPolicy: 'cache-and-network' });
  const detail = data?.bankCheck;

  return (
    <QueryGuard
      loading={loading && !detail}
      error={error}
      notFound={!detail}
      notFoundText={t('finance.bankChecks.notFound')}
      notFoundSeverity="warning"
      spinnerSx={{ p: 6 }}
    >
      {() => (detail ? <Body detail={detail} /> : null)}
    </QueryGuard>
  );
}
