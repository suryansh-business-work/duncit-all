import { Box, Stack, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';

export interface PayslipRow {
  key: string;
  label: string;
  /** A second, quieter line: the monthly figure behind a prorated amount, a target month, a note. */
  secondary?: string | null;
  amount: string;
}

interface Props {
  title: string;
  subtitle?: string;
  rows: PayslipRow[];
  /** The section's sum, under a rule; omitted when the section has no total of its own. */
  total?: { label: string; amount: string };
  testId: string;
}

const rowSx = { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2 };

/** One block of a payslip — earnings, deductions, … — as label and amount pairs. Hidden when it has no lines. */
export default function PayslipLineSection({ title, subtitle, rows, total, testId }: Readonly<Props>) {
  if (rows.length === 0) return null;
  return (
    <SectionCard title={title} subtitle={subtitle}>
      <Stack component="dl" spacing={1.5} sx={{ m: 0 }} data-testid={testId}>
        {rows.map((row) => (
          <Box key={row.key} sx={rowSx}>
            <Box component="dt" sx={{ minWidth: 0 }}>
              <Typography variant="body2">{row.label}</Typography>
              {row.secondary && (
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {row.secondary}
                </Typography>
              )}
            </Box>
            <Typography component="dd" variant="body2" sx={{ m: 0 }}>
              {row.amount}
            </Typography>
          </Box>
        ))}
        {total && (
          <Box sx={{ ...rowSx, borderTop: 1, borderColor: 'divider', pt: 1.5 }}>
            <Typography component="dt" variant="subtitle2">
              {total.label}
            </Typography>
            <Typography component="dd" variant="subtitle2" sx={{ m: 0 }}>
              {total.amount}
            </Typography>
          </Box>
        )}
      </Stack>
    </SectionCard>
  );
}
