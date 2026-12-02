import { Fragment } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Card, Divider, Stack, Typography } from '@mui/material';
import { Loader, PayoutBreakdownRow } from '@duncit/ui';
import { hostPayoutLines, hostPayoutTotal, parseApiError, type HostPayoutLine } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import StudioPageHeader from '../../components/studio/StudioPageHeader';
import { PARTNER_HOST_PAYOUTS, type PartnerHostPayout, type PartnerHostPayoutsData } from './queries';

const STATUS_COLOR: Record<string, 'warning' | 'success' | 'error'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

/**
 * Host Options → Host Share: every completion payout the host has earned, its
 * breakdown and status. The lines and payable amount are @duncit/utils'
 * (`hostPayoutLines` / `hostPayoutTotal`) and the row is @duncit/ui's, so a
 * host reads the same numbers here as on mWeb and in the app.
 */
export default function HostSharePage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<PartnerHostPayoutsData>(PARTNER_HOST_PAYOUTS, {
    fetchPolicy: 'cache-and-network',
  });
  const payouts = data?.myHostPayouts ?? [];
  const symbol = data?.publicFinanceSettings?.currency_symbol ?? '₹';
  const shown = (line: HostPayoutLine) => ({
    label: line.vars ? t(line.key, { vars: line.vars }) : t(line.key),
    value: `${symbol}${line.value.toFixed(2)}`,
  });
  const row = (payout: PartnerHostPayout) => (
    <PayoutBreakdownRow
      testId={`host-share-row-${payout.id}`}
      title={payout.pod_title}
      status={payout.status}
      statusColor={STATUS_COLOR[payout.status] ?? 'default'}
      lines={hostPayoutLines(payout.breakdown).map(shown)}
      total={shown(hostPayoutTotal(payout))}
    />
  );

  let body;
  if (loading && !data) {
    body = <Loader size={24} sx={{ py: 4 }} />;
  } else if (error) {
    body = (
      <Alert severity="error" data-testid="host-share-error" sx={{ m: 2 }}>
        {parseApiError(error)}
      </Alert>
    );
  } else if (payouts.length === 0) {
    body = (
      <Typography data-testid="host-share-empty" variant="body2" sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>
        {t('mweb.hostManage.completeAPodToSeeYour')}
      </Typography>
    );
  } else {
    body = payouts.map((payout, index) => (
      <Fragment key={payout.id}>
        {index > 0 ? <Divider /> : null}
        {row(payout)}
      </Fragment>
    ));
  }

  return (
    <Stack spacing={2.5} sx={{ width: '100%', maxWidth: 900 }} data-testid="host-share-page">
      <StudioPageHeader
        title={t('mweb.studioOptions.hostShare')}
        hint={t('mweb.studioOptions.hostShareHint')}
        info={t('studioMenu.info.hostShare')}
      />
      <Card variant="outlined">{body}</Card>
    </Stack>
  );
}
