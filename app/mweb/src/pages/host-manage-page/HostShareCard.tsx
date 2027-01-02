import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Chip, CircularProgress, Stack, Typography } from '@mui/material';
import { PayoutBreakdownRow } from '@duncit/ui';
import { hostPayoutLines, hostPayoutTotal, type HostPayoutAmounts, type HostPayoutLine } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';

export const MY_HOST_PAYOUTS = gql`
  query MyHostPayouts {
    myHostPayouts {
      id
      pod_title
      status
      amount_requested
      approved_amount
      breakdown {
        collected_total
        venue_bill
        gst_pct
        gst_amount
        duncit_pct
        duncit_amount
        payout_pct
        payout_amount
        version
        share_amount
        commission_pct
        commission_amount
      }
      created_at
    }
    publicFinanceSettings {
      currency_symbol
    }
  }
`;

type Status = 'PENDING' | 'APPROVED' | 'REJECTED';

interface HostPayout extends HostPayoutAmounts {
  id: string;
  pod_title: string;
  status: string;
}

interface MyHostPayoutsData {
  myHostPayouts: HostPayout[];
  publicFinanceSettings: { currency_symbol: string } | null;
}
const STATUS_COLOR: Record<Status, 'warning' | 'success' | 'error'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

/** One payout: its lines and payable amount from @duncit/utils, drawn by @duncit/ui's row —
 * the same words and numbers the Partners console and the native app show. */
function PayoutRow({ payout, symbol, first }: Readonly<{ payout: HostPayout; symbol: string; first: boolean }>) {
  const { t } = useTranslation();
  const fmt = (n: number) => `${symbol}${n.toFixed(2)}`;
  const shown = (line: HostPayoutLine) => ({
    label: line.vars ? t(line.key, { vars: line.vars }) : t(line.key),
    value: fmt(line.value),
  });
  return (
    <PayoutBreakdownRow
      testId={`host-share-row-${payout.id}`}
      title={payout.pod_title}
      status={payout.status}
      statusColor={STATUS_COLOR[payout.status as Status] ?? 'default'}
      lines={hostPayoutLines(payout.breakdown).map(shown)}
      total={shown(hostPayoutTotal(payout))}
      collapsible
      defaultOpen={first}
    />
  );
}

/** "Host Share" — every completion payout this host has earned, with status. */
export default function HostShareCard() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<MyHostPayoutsData>(MY_HOST_PAYOUTS, { fetchPolicy: 'cache-and-network' });
  const payouts = data?.myHostPayouts ?? [];
  const symbol = data?.publicFinanceSettings?.currency_symbol ?? '₹';

  let body;
  if (loading && !data) {
    body = (
      <Stack
        data-testid="host-share-loading"
        sx={{
          alignItems: "center",
          py: 3
        }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} size={20} />
      </Stack>
    );
  } else if (error) {
    body = (
      <Alert data-testid="host-share-error" severity="error" sx={{ m: 2 }}>
        {error.message}
      </Alert>
    );
  } else if (payouts.length === 0) {
    body = (
      <Typography
        data-testid="host-share-empty"
        variant="body2"
        sx={{ px: 2, py: 2.5, textAlign: 'center', color: 'text.secondary' }}
      >
        {t('mweb.hostManage.completeAPodToSeeYour')}
      </Typography>
    );
  } else {
    body = null;
  }

  return (
    <Stack data-testid="host-share-section" spacing={1.5}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <Typography variant="body2" sx={{ flex: 1, color: 'text.secondary' }}>
          {t('studioMenu.info.hostShare')}
        </Typography>
        <Chip size="small" label={payouts.length} />
      </Stack>
      {body ? (
        <Box sx={SURFACE_SX}>{body}</Box>
      ) : (
        payouts.map((p, index) => (
          <Box key={p.id} sx={{ ...SURFACE_SX, overflow: 'hidden' }}>
            <PayoutRow payout={p} symbol={symbol} first={index === 0} />
          </Box>
        ))
      )}
    </Stack>
  );
}
