import { useState } from 'react';
import { Box, Chip, Collapse, Divider, Stack, Typography } from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import { DuncitIconButton } from '@duncit/buttons';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface PayoutBreakdown {
  version: number;
  share_amount: number;
  commission_pct: number;
  commission_amount: number;
  payout_amount: number;
}

export interface VenuePayout {
  id: string;
  pod_title: string;
  status: string;
  amount_requested: number;
  approved_amount?: number | null;
  created_at: string;
  breakdown?: PayoutBreakdown | null;
}

const STATUS_COLOR: Record<string, 'warning' | 'success' | 'error'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

function PayoutRow({ payout, symbol }: Readonly<{ payout: VenuePayout; symbol: string }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { formatDate } = useDateFormat();
  const fmt = (n: number) => `${symbol}${(Number(n) || 0).toFixed(2)}`;
  const b = payout.breakdown;
  const payable = payout.approved_amount ?? b?.payout_amount ?? payout.amount_requested;
  const expandable = (b?.version ?? 0) >= 2;

  const rowTestId = `venue-payout-${payout.id}`;
  return (
    <Box sx={{ px: 2, py: 1.5 }} data-testid={rowTestId}>
      <Stack direction="row" spacing={1} sx={{
        alignItems: "center"
      }}>
        <Typography noWrap sx={{ flex: 1, fontSize: '0.95rem', fontWeight: 600 }}>
          {payout.pod_title}
        </Typography>
        <Chip size="small" color={STATUS_COLOR[payout.status] ?? 'default'} label={payout.status} data-testid={`${rowTestId}-status`} />
      </Stack>
      <Stack
        direction="row"
        spacing={1}
        sx={{
          alignItems: "center",
          mt: 0.25
        }}>
        <Typography
          variant="caption"
          noWrap
          sx={{
            color: "text.secondary",
            flex: 1
          }}>
          {formatDate(payout.created_at)}
        </Typography>
        <Typography sx={{ fontSize: '1rem', fontWeight: 700 }} data-testid={`${rowTestId}-amount`}>
          {fmt(payable)}
        </Typography>
        {expandable && (
          <DuncitIconButton
            size="small"
            aria-label={t('mweb.venueEarnings.showPayoutBreakdown')}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}
            data-testid={`${rowTestId}-expand`}
          >
            <ExpandMoreRoundedIcon fontSize="small" />
          </DuncitIconButton>
        )}
      </Stack>
      {expandable && b && (
        <Collapse in={open} unmountOnExit data-testid={`${rowTestId}-breakdown`}>
          <Typography
            variant="caption"
            sx={{
              color: "text.secondary",
              display: 'block',
              mt: 0.5
            }}>
            Slot price {fmt(b.share_amount)} − commission ({b.commission_pct}%) {fmt(b.commission_amount)} = {fmt(payable)}
          </Typography>
        </Collapse>
      )}
    </Box>
  );
}

/** Venue payout history — one row per completion release, expandable v2 math,
 * split by hairlines inside the history card. */
export default function PayoutList({ payouts, symbol }: Readonly<{ payouts: VenuePayout[]; symbol: string }>) {
  return (
    <Stack divider={<Divider sx={{ mx: 2 }} />} data-testid="venue-payout-list" sx={RISE_CHILDREN_SX}>
      {payouts.map((payout) => (
        <PayoutRow key={payout.id} payout={payout} symbol={symbol} />
      ))}
    </Stack>
  );
}
