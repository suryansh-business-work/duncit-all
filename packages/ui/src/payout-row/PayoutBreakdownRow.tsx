import { Box, Chip, Stack, Typography } from '@mui/material';

/** One labelled amount, already translated and formatted by the caller. */
export interface PayoutRowLine {
  label: string;
  value: string;
}

export interface PayoutBreakdownRowProps {
  /** What the payout is for — the pod's title. */
  title: string;
  /** The payout's status, as the caller words it. */
  status: string;
  statusColor: 'warning' | 'success' | 'error' | 'default';
  /** The breakdown above the payable amount (`hostPayoutLines` in @duncit/utils). */
  lines: PayoutRowLine[];
  /** The payable amount, in the accent colour (`hostPayoutTotal`). */
  total: PayoutRowLine;
  testId: string;
}

/**
 * One payout in a Host Share list: the pod, its status chip, the breakdown
 * lines and the payable amount. Words and numbers come in ready to show, so
 * mWeb and the Partners console draw the same row from their own bundles.
 */
export function PayoutBreakdownRow({ title, status, statusColor, lines, total, testId }: Readonly<PayoutBreakdownRowProps>) {
  return (
    <Box data-testid={testId} sx={{ px: 2, py: 1.75 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
        <Typography sx={{ flex: 1, fontSize: '0.9375rem', fontWeight: 600 }} noWrap>
          {title}
        </Typography>
        <Chip color={statusColor} label={status} sx={{ height: 24 }} />
      </Stack>
      <Stack spacing={0.25}>
        {lines.map((line) => (
          <Stack key={line.label} direction="row" sx={{ justifyContent: 'space-between' }}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {line.label}
            </Typography>
            <Typography variant="caption">{line.value}</Typography>
          </Stack>
        ))}
        <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 0.25 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {total.label}
          </Typography>
          <Typography variant="body2" sx={{ color: 'accent.main', fontWeight: 700 }}>
            {total.value}
          </Typography>
        </Stack>
      </Stack>
    </Box>
  );
}
