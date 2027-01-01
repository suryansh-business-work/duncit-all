import { useState } from 'react';
import { Box, ButtonBase, Chip, Collapse, Divider, Stack, Typography } from '@mui/material';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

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
  /** Fold the breakdown behind a header that already shows the payable amount. */
  collapsible?: boolean;
  /** Whether a folded row starts open. */
  defaultOpen?: boolean;
}

function Lines({ lines }: Readonly<{ lines: PayoutRowLine[] }>) {
  return (
    <>
      {lines.map((line) => (
        <Stack key={line.label} direction="row" sx={{ justifyContent: 'space-between' }}>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {line.label}
          </Typography>
          <Typography variant="caption">{line.value}</Typography>
        </Stack>
      ))}
    </>
  );
}

function Total({ total }: Readonly<{ total: PayoutRowLine }>) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 0.25 }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {total.label}
      </Typography>
      <Typography variant="body2" sx={{ color: 'accent.main', fontWeight: 700 }}>
        {total.value}
      </Typography>
    </Stack>
  );
}

function FoldedRow({
  title,
  status,
  statusColor,
  lines,
  total,
  testId,
  defaultOpen = false,
}: Readonly<PayoutBreakdownRowProps>) {
  const [open, setOpen] = useState(defaultOpen);
  const Chevron = open ? ExpandLessIcon : ExpandMoreIcon;
  return (
    <Box data-testid={testId}>
      <ButtonBase
        data-testid={`${testId}-toggle`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        sx={{
          width: '100%',
          gap: 1,
          px: 2,
          py: 1.75,
          textAlign: 'left',
          justifyContent: 'space-between',
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            component="span"
            noWrap
            sx={{ display: 'block', fontSize: '0.9375rem', fontWeight: 600, mb: 0.75 }}
          >
            {title}
          </Typography>
          <Chip component="span" color={statusColor} label={status} sx={{ height: 24 }} />
        </Box>
        <Box component="span" sx={{ textAlign: 'right' }}>
          <Typography
            component="span"
            variant="caption"
            sx={{ display: 'block', color: 'text.secondary' }}
          >
            {total.label}
          </Typography>
          <Typography component="span" sx={{ display: 'block', fontWeight: 700 }}>
            {total.value}
          </Typography>
        </Box>
        <Chevron fontSize="small" sx={{ color: 'text.secondary' }} />
      </ButtonBase>
      <Collapse in={open} unmountOnExit>
        <Stack spacing={0.75} sx={{ px: 2, pb: 1.75 }}>
          <Lines lines={lines} />
          <Divider sx={{ borderStyle: 'dashed' }} />
          <Total total={total} />
        </Stack>
      </Collapse>
    </Box>
  );
}

/**
 * One payout in a Host Share list: the pod, its status chip, the breakdown
 * lines and the payable amount. Words and numbers come in ready to show, so
 * mWeb and the Partners console draw the same row from their own bundles.
 * `collapsible` is the phone layout: the amount up front, the lines behind it.
 */
export function PayoutBreakdownRow(props: Readonly<PayoutBreakdownRowProps>) {
  const { title, status, statusColor, lines, total, testId, collapsible } = props;
  if (collapsible) return <FoldedRow {...props} />;
  return (
    <Box data-testid={testId} sx={{ px: 2, py: 1.75 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
        <Typography sx={{ flex: 1, fontSize: '0.9375rem', fontWeight: 600 }} noWrap>
          {title}
        </Typography>
        <Chip color={statusColor} label={status} sx={{ height: 24 }} />
      </Stack>
      <Stack spacing={0.25}>
        <Lines lines={lines} />
        <Total total={total} />
      </Stack>
    </Box>
  );
}
