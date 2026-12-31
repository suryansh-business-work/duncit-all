import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import SectionHeader from '../../components/SectionHeader';
import { AIRY } from '../../components/ui-standard';
import { SURFACE_SX } from '../../theme';
import { useStudioCopy } from '../useStudioCopy';

export interface KeyNumber {
  testId: string;
  labelKey: string;
  value: string | number;
  /** One short line on what the figure counts. */
  hintKey: string;
}

/** "Key numbers": a studio's figures, two to a row, each with a line on what it counts. Native twin: HighlightsSection. */
export default function KeyNumbers({ items, note }: Readonly<{ items: readonly KeyNumber[]; note?: ReactNode }>) {
  const { t } = useStudioCopy();
  return (
    <Stack component="section" spacing={1.5} data-testid="studio-highlights">
      <SectionHeader testId="studio-highlights-header" title={t('studioApp.dashboard.keyNumbers')} />
      {note}
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
        {items.map((item) => (
          <Box key={item.testId} data-testid={item.testId} sx={{ ...SURFACE_SX, minWidth: 0, p: 2, borderRadius: AIRY.radius }}>
            <Typography noWrap sx={{ fontSize: 13, fontWeight: 600, color: 'text.secondary' }}>
              {t(item.labelKey)}
            </Typography>
            <Typography data-testid={`${item.testId}-figure`} noWrap sx={{ fontSize: 22, fontWeight: 700, lineHeight: '32px' }}>
              {item.value}
            </Typography>
            <Typography sx={{ fontSize: 12, lineHeight: '16px', color: 'text.secondary' }}>{t(item.hintKey)}</Typography>
          </Box>
        ))}
      </Box>
    </Stack>
  );
}
