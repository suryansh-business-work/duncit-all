import { Box } from '@mui/material';
import { InfoRow, SectionCard } from '@duncit/ui';
import type { ReviewRow } from '../../wizard/ReviewStep';

interface Props {
  title: string;
  rows: readonly ReviewRow[];
}

const GRID = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' } } as const;

/** What a campaign is made of, a label over each value. */
export default function Facts({ title, rows }: Readonly<Props>) {
  return (
    <SectionCard title={title}>
      <Box sx={GRID} data-testid="content-facts">
        {rows.map(({ label, value }) => (
          <InfoRow key={label} label={label} value={value} valueSx={{ wordBreak: 'break-word' }} />
        ))}
      </Box>
    </SectionCard>
  );
}
