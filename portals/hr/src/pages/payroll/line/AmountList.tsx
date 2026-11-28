import type { ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';
import { InfoRow } from '@duncit/ui';

export interface AmountItem {
  key: string;
  label: ReactNode;
  value: string;
}

interface Props {
  title: string;
  items: readonly AmountItem[];
  /** The section's total, in bold under its rows. */
  total?: { label: string; value: string };
  testId: string;
}

/** One part of a payslip — earnings, deductions, employer costs — as label and amount rows. */
export default function AmountList({ title, items, total, testId }: Readonly<Props>) {
  if (items.length === 0 && !total) return null;
  return (
    <Stack spacing={0.75} data-testid={testId}>
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      {items.map((item) => (
        <InfoRow key={item.key} variant="split" label={item.label} value={item.value} />
      ))}
      {total && <InfoRow variant="split" bold label={total.label} value={total.value} />}
    </Stack>
  );
}
