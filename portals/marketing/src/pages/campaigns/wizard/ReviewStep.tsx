import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { InfoRow, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';

export interface ReviewRow {
  label: string;
  value: ReactNode;
}

interface Props {
  /** When it goes out: the schedule fields. */
  schedule: ReactNode;
  /** Who it goes to and what it says. */
  rows: readonly ReviewRow[];
  /** What it is likely to come to: how many get it, how long it takes, what it costs. */
  estimates: readonly ReviewRow[];
  /** The channel's own preview. */
  children?: ReactNode;
}

const GRID = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' } } as const;

/** The last step: everything that was chosen, what it will come to, and when it goes. */
export default function ReviewStep({ schedule, rows, estimates, children }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <SectionCard title={t('marketing.campaigns.review.title')}>
        <Box sx={GRID} data-testid="review-rows">
          {rows.map(({ label, value }) => (
            <InfoRow key={label} label={label} value={value} />
          ))}
        </Box>
      </SectionCard>
      <SectionCard title={t('marketing.campaigns.review.estimates')}>
        <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: 'wrap' }} data-testid="review-estimates">
          {estimates.map(({ label, value }) => (
            <Box key={label}>
              <Typography variant="h5" component="p">
                {value}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {label}
              </Typography>
            </Box>
          ))}
        </Stack>
      </SectionCard>
      {schedule}
      {children}
    </Stack>
  );
}
