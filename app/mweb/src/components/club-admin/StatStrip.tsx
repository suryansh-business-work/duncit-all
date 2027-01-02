import { Box, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';

export interface StripStat {
  testId: string;
  label: string;
  value: string;
}

/** A Club Admin row's figures in one tinted box: each value over its muted name. Native twin: components/club-admin/StatStrip. */
export default function StatStrip({ stats }: Readonly<{ stats: readonly StripStat[] }>) {
  return (
    <Box sx={{ display: 'flex', gap: 1, px: 1, py: 1.5, borderRadius: `${radii.lg}px`, bgcolor: 'action.hover' }}>
      {stats.map((stat) => (
        <Stack key={stat.testId} data-testid={stat.testId} sx={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
          <Typography noWrap sx={{ maxWidth: '100%', fontSize: 14, fontWeight: 700 }}>
            {stat.value}
          </Typography>
          <Typography noWrap variant="caption" sx={{ maxWidth: '100%', color: 'text.secondary' }}>
            {stat.label}
          </Typography>
        </Stack>
      ))}
    </Box>
  );
}
